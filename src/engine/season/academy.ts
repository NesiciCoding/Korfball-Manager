import { clamp, SeededRng } from '../rng';
import { youthAges, youthHandicap } from './pyramid/levels';
import { getOverallRating } from '../match/tactics';
import { generatePlayer } from '../generator/worldGen';
import { scoutAccuracyBonus, staffRating } from './staff';
import { TUNING } from '../tuning';
import type {
  Club,
  Gender,
  Player,
  PlayerAttributes,
  PlayerRole,
  TrainingFocus,
  YouthProspect,
} from '../types';

export interface YouthMatchGain {
  playerId: string;
  attribute: keyof PlayerAttributes;
  amount: number;
}

export interface YouthMatchResult {
  ok: true;
  goalsFor: number;
  goalsAgainst: number;
  result: 'win' | 'draw' | 'loss';
  gains: YouthMatchGain[];
  playersUsed: number;
}

export interface YouthMatchFailure {
  ok: false;
  message: string;
}

export type YouthMatchOutcome = YouthMatchResult | YouthMatchFailure;

const ATTACK_KEYS: Array<keyof PlayerAttributes> = ['shooting', 'composure', 'cutting', 'passing'];
const DEFENSE_KEYS: Array<keyof PlayerAttributes> = ['marking', 'stealing', 'rebounding', 'teamwork'];
const FITNESS_KEYS: Array<keyof PlayerAttributes> = ['stamina', 'pace'];
const ALL_KEYS: Array<keyof PlayerAttributes> = [...ATTACK_KEYS, ...DEFENSE_KEYS, ...FITNESS_KEYS];

function roundAcademyMoney(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Current academy level (1-5); old saves without the field use level 1. */
export function academyLevel(club: Pick<Club, 'academyLevel'>): number {
  return clamp(Math.round(club.academyLevel ?? 1), 1, TUNING.academy.maxLevel);
}

/** Cost to move the academy one level up, or null when it is at the maximum. */
export function academyUpgradeCost(club: Pick<Club, 'academyLevel'>): number | null {
  const level = academyLevel(club);
  if (level >= TUNING.academy.maxLevel) return null;
  return TUNING.academy.upgradeCosts[level] ?? null;
}

/** Money the academy costs each season (level 1 uses the free annual intake). */
export function academySeasonCost(level: number): number {
  const safe = clamp(Math.round(level), 1, TUNING.academy.maxLevel);
  if (safe <= 1) return 0;
  return roundAcademyMoney((safe - 1) * TUNING.academy.seasonCostPerLevel);
}

/** Extra youth intake players per season from the academy level (0 at level 1). */
export function academyIntakeBonus(level: number): number {
  const safe = clamp(Math.round(level), 1, TUNING.academy.maxLevel);
  if (safe <= 1) return 0;
  return 1 + Math.floor((safe - 2) / 2);
}

/** Extra quality tier for youth intake from the academy level (0 at level 1). */
export function academyQualityBoost(level: number): number {
  const safe = clamp(Math.round(level), 1, TUNING.academy.maxLevel);
  if (safe <= 1) return 0;
  return 1 + Math.floor((safe - 2) / 2);
}

/** How many potential points a scouting report may be off at this academy level. */
export function scoutingPotentialError(level: number): number {
  const safe = clamp(Math.round(level), 1, TUNING.academy.maxLevel);
  const table = TUNING.academy.scoutUncertaintyByLevel;
  return table[safe - 1] ?? table[table.length - 1] ?? 12;
}

function hashText(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Generates a few scouted young candidates for the club this season.
 * Better academy levels give a narrower potential range and slightly better players.
 */
export function generateYouthProspects(
  club: Pick<Club, 'id' | 'tier' | 'academyLevel' | 'staff' | 'classId'>,
  worldSeed: number,
  season: number,
): YouthProspect[] {
  const level = academyLevel(club);
  const rng = new SeededRng((worldSeed ^ (season * 2654435761) ^ hashText(club.id)) >>> 0);
  const scoutRating = staffRating(club, 'scout');
  const count =
    TUNING.academy.scoutProspects +
    (level >= 4 ? 1 : 0) +
    (scoutRating >= 4 ? 1 : 0);
  const error = Math.max(2, scoutingPotentialError(level) - scoutAccuracyBonus(club));
  const roles: readonly PlayerRole[] = ['shooter', 'rebounder', 'playmaker', 'allrounder'];
  const qualityTier = clamp(club.tier + Math.max(0, Math.floor((level - 1) / 2)), 1, 5);
  // A youth team scouts players of its own age group.
  const ages = club.classId ? youthAges(club.classId) : null;
  const handicap = club.classId ? youthHandicap(club.classId) / 4.5 : 0;
  const prospects: YouthProspect[] = [];
  for (let i = 0; i < count; i++) {
    const gender: Gender = i % 2 === 0 ? 'F' : 'M';
    const role = roles[i % roles.length]!;
    const player = generatePlayer(
      rng,
      `${club.id}-scout-s${season}-${i + 1}`,
      gender,
      role,
      qualityTier - handicap,
      false,
      ages ?? [16, 19],
    );
    const potentialMin = clamp(player.potential - error, 40, 99);
    const potentialMax = clamp(player.potential + error, 40, 99);
    prospects.push({ player, potentialMin, potentialMax });
  }
  return prospects;
}

function focusKeys(focus: TrainingFocus): Array<keyof PlayerAttributes> {
  if (focus === 'attack') return ATTACK_KEYS;
  if (focus === 'defense') return DEFENSE_KEYS;
  if (focus === 'fitness' || focus === 'youth') return FITNESS_KEYS;
  return ALL_KEYS;
}

/** Healthy players young enough for the academy youth team. */
export function youthMatchEligiblePlayers(club: Pick<Club, 'roster'>): Player[] {
  return club.roster.filter(
    (p) => p.age <= TUNING.academy.youthMatchMaxAge && p.injuryMatches === 0,
  );
}

/**
 * Plays a youth match for the club's young players. This uses no first-team
 * round: the caller only needs to advance its own youth-match bookkeeping.
 * Mutates the eligible players (small attribute growth, form and morale lift).
 */
export function playYouthMatch(
  club: Club,
  rng: SeededRng,
  _season = 1,
  _round = 1,
): YouthMatchOutcome {
  const eligible = youthMatchEligiblePlayers(club);
  if (eligible.length < TUNING.academy.youthMatchMinPlayers) {
    return {
      ok: false,
      message: `You need at least ${TUNING.academy.youthMatchMinPlayers} fit U${TUNING.academy.youthMatchMaxAge} players for a youth match.`,
    };
  }
  const level = academyLevel(club);
  const strength =
    eligible.reduce((sum, p) => sum + getOverallRating(p), 0) / eligible.length;
  const opponentStrength = strength + rng.range(-6, 6) + (clamp(club.tier, 1, 5) - 3) * 2;
  const diff = (strength - opponentStrength) / 12;
  const goalsFor = clamp(Math.round(rng.range(0, 4.2) + diff), 0, 9);
  const goalsAgainst = clamp(Math.round(rng.range(0, 4.2) - diff), 0, 9);
  const result: YouthMatchResult['result'] =
    goalsFor > goalsAgainst ? 'win' : goalsFor === goalsAgainst ? 'draw' : 'loss';

  const gains: YouthMatchGain[] = [];
  for (const p of eligible) {
    p.form = Math.round(clamp(p.form + (result === 'win' ? 3 : result === 'draw' ? 2 : 1), 20, 95));
    p.morale = Math.round(clamp(p.morale + 1, TUNING.morale.min, TUNING.morale.max));
    if (getOverallRating(p) >= p.potential) continue;
    const chance = TUNING.academy.youthMatchTrainChance + level * TUNING.academy.youthMatchLevelBonus;
    if (!rng.chance(chance)) continue;
    const keys = focusKeys(p.trainingFocus ?? club.trainingFocus ?? 'balanced');
    const key = rng.pick(keys);
    if (p.attributes[key] < 96) {
      p.attributes[key] += 1;
      gains.push({ playerId: p.id, attribute: key, amount: 1 });
    }
  }
  return {
    ok: true,
    goalsFor,
    goalsAgainst,
    result,
    gains,
    playersUsed: eligible.length,
  };
}
