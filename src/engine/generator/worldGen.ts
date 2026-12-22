import { LEAGUE_DEFAULTS } from '../constants';
import { TUNING } from '../tuning';
import { clamp, SeededRng } from '../rng';
import { buildDefaultTactics } from '../season/aiManager';
import { generateDoubleRoundRobin, leagueFixturePrefix } from '../season/scheduler';
import { generateCup } from '../season/cup';
import { SECOND_DIVISION_NAME, divisionCompetitionId } from '../season/competitions';
import type {
  Club,
  Competition,
  Gender,
  LeagueWorld,
  Player,
  PlayerAttributes,
  PlayerRole,
} from '../types';
import {
  CLUB_TEMPLATES,
  FEMALE_FIRST_NAMES,
  LAST_NAMES,
  MALE_FIRST_NAMES,
} from './names';

const ROLES: readonly PlayerRole[] = ['shooter', 'rebounder', 'playmaker', 'allrounder'];

function makeAttr(rng: SeededRng, mean: number, spread = 9): PlayerAttributes {
  const roll = (offset = 0) => Math.round(clamp(rng.gaussian(mean + offset, spread), 28, 96));
  return {
    shooting: roll(),
    composure: roll(),
    cutting: roll(),
    passing: roll(),
    marking: roll(),
    stealing: roll(),
    rebounding: roll(),
    stamina: roll(3),
    pace: roll(),
    teamwork: roll(2),
  };
}

function applyRoleProfile(attrs: PlayerAttributes, role: PlayerRole): PlayerAttributes {
  const boost = (v: number, d: number) => Math.round(clamp(v + d, 28, 98));
  switch (role) {
    case 'shooter':
      return {
        ...attrs,
        shooting: boost(attrs.shooting, 11),
        composure: boost(attrs.composure, 7),
        cutting: boost(attrs.cutting, 5),
        rebounding: boost(attrs.rebounding, -5),
      };
    case 'rebounder':
      return {
        ...attrs,
        rebounding: boost(attrs.rebounding, 13),
        marking: boost(attrs.marking, 5),
        teamwork: boost(attrs.teamwork, 4),
        shooting: boost(attrs.shooting, -6),
      };
    case 'playmaker':
      return {
        ...attrs,
        passing: boost(attrs.passing, 12),
        teamwork: boost(attrs.teamwork, 8),
        stealing: boost(attrs.stealing, 5),
        composure: boost(attrs.composure, 4),
      };
    case 'allrounder':
      return {
        ...attrs,
        stamina: boost(attrs.stamina, 6),
        marking: boost(attrs.marking, 4),
        cutting: boost(attrs.cutting, 4),
        pace: boost(attrs.pace, 4),
      };
  }
}

export function generatePlayer(
  rng: SeededRng,
  id: string,
  gender: Gender,
  preferredRole: PlayerRole,
  clubTier: number,
  isStarterSlot: boolean,
  ageRange?: [number, number],
): Player {
  const firstPool = gender === 'M' ? MALE_FIRST_NAMES : FEMALE_FIRST_NAMES;
  const firstName = rng.pick(firstPool);
  const lastName = rng.pick(LAST_NAMES);

  // Tier 1 ≈ avg 53, Tier 5 ≈ avg 71 (starters slightly stronger than bench depth).
  const baseMean = 49 + clubTier * 4.5 + (isStarterSlot ? 3.5 : -4.5);
  const attrs = applyRoleProfile(makeAttr(rng, baseMean, 7.5), preferredRole);

  const age = ageRange
    ? rng.int(ageRange[0], ageRange[1])
    : isStarterSlot
      ? rng.int(20, 31)
      : rng.int(17, 29);
  const baseHeight = gender === 'M' ? 186 : 173;
  const roleHeightBonus = preferredRole === 'rebounder' ? 5 : 0;
  const heightCm = Math.round(clamp(rng.gaussian(baseHeight + roleHeightBonus, 5.5), 160, 208));

  const growthHeadroom = Math.max(0, 27 - age) * 1.9;
  const potential = Math.round(clamp(baseMean + growthHeadroom + rng.range(2, 16), 45, 98));

  return {
    id,
    firstName,
    lastName,
    gender,
    age,
    heightCm,
    preferredRole,
    attributes: attrs,
    potential,
    fitness: rng.int(88, 100),
    form: rng.int(44, 58),
    morale: rng.int(55, 76),
    injuryMatches: 0,
  };
}

/**
 * Creates a balanced roster (7–8 players per gender) for a club of a given tier.
 * The first 4 players of each gender cover all 4 core roles cleanly.
 */
export function createClubRoster(rng: SeededRng, clubId: string, tier: number): Player[] {
  const roster: Player[] = [];
  const perGender = rng.int(
    LEAGUE_DEFAULTS.SQUAD_MIN_PER_GENDER,
    LEAGUE_DEFAULTS.SQUAD_MAX_PER_GENDER,
  );
  for (const gender of ['F', 'M'] as Gender[]) {
    for (let i = 0; i < perGender; i++) {
      const role: PlayerRole = i < 4 ? ROLES[i]! : rng.pick(ROLES);
      const isStarter = i < 4;
      roster.push(
        generatePlayer(rng, `${clubId}-${gender.toLowerCase()}${i + 1}`, gender, role, tier, isStarter),
      );
    }
  }
  return roster;
}

/**
 * Generates a Dutch/Belgian-inspired fictional indoor korfball world with two
 * divisions of 10 clubs each and a national cup. Uses the first
 * `clubCount * 2` entries of CLUB_TEMPLATES (default 10 per division, 20 clubs).
 * The top 10 templates form Division 1, the next 10 form Division 2.
 * Each club receives 7–8 male and 7–8 female players with complementary roles, plus
 * validated default 2M+2F tactics for both vaks.
 */
export function generateLeagueWorld(
  seed = 20261220,
  name = 'Lowlands Premier League',
  clubCount = LEAGUE_DEFAULTS.CLUB_COUNT,
): LeagueWorld {
  const rng = new SeededRng(seed);
  const clubs: Club[] = [];
  const perDivision = Math.max(2, Math.min(clubCount, Math.floor(CLUB_TEMPLATES.length / 2)));
  const divisionCount = 2;
  const selectedTemplates = CLUB_TEMPLATES.slice(0, Math.min(perDivision * divisionCount, CLUB_TEMPLATES.length));

  selectedTemplates.forEach((tpl, clubIdx) => {
    const clubId = `club-${clubIdx + 1}`;
    const division = Math.floor(clubIdx / perDivision) + 1;
    const roster = createClubRoster(rng, clubId, tpl.tier);
    // Spread initial contract lengths so not every player expires in the same season.
    const contractSpan = TUNING.contracts.initialMaxYears - TUNING.contracts.initialMinYears + 1;
    roster.forEach((player, idx) => {
      player.contractEnd = TUNING.contracts.initialMinYears + (idx % contractSpan);
    });
    const club: Club = {
      id: clubId,
      name: tpl.name,
      identity: { ...tpl.identity },
      tier: tpl.tier,
      division,
      roster,
      defaultTactics: buildDefaultTactics(roster),
      budget: TUNING.economy.budgetBase + tpl.tier * TUNING.economy.budgetPerTier,
      trainingFocus: 'balanced',
      facilityLevel: 1,
    };
    clubs.push(club);
  });

  const competitions: Competition[] = [];
  const divisionNames: Record<number, string> = { 1: name, 2: SECOND_DIVISION_NAME };
  let leagueRounds = 18;
  for (let division = 1; division <= divisionCount; division++) {
    const ids = clubs.filter((c) => c.division === division).map((c) => c.id);
    if (ids.length < 2) continue;
    const schedule = generateDoubleRoundRobin(ids, 1, leagueFixturePrefix(division));
    leagueRounds = schedule.totalRegularRounds;
    competitions.push({
      id: divisionCompetitionId(division),
      name: divisionNames[division] ?? `${name} Division ${division}`,
      kind: 'league',
      division,
      seasonNumber: 1,
      schedule,
    });
  }

  competitions.push(
    generateCup(clubs, 1, leagueRounds, new SeededRng((seed ^ 0x51f15e) >>> 0)),
  );

  return {
    name,
    seasonNumber: 1,
    seed,
    clubs,
    competitions,
  };
}
