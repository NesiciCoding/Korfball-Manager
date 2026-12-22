import { getOverallRating } from '../match/tactics';
import type { SeededRng } from '../rng';
import { TUNING } from '../tuning';
import type { Club, Player, PlayerAttributes } from '../types';
import { academyLevel } from './academy';
import { staffRating } from './staff';
import { partTier } from './venue';

export interface ReserveReport {
  goalsFor: number;
  goalsAgainst: number;
  playerIds: string[];
  gains: Array<{ playerId: string; attribute: keyof PlayerAttributes }>;
}

/** Young players and young female prospects get the reserve development boost. */
export function isReserveProspect(p: Pick<Player, 'age' | 'gender'>): boolean {
  const c = TUNING.reserves;
  return p.age < c.prospectAge || (p.gender === 'F' && p.age < c.femaleProspectAge);
}

/**
 * Simulated reserve match for the healthy players who did not play in the first team.
 * Prospects can improve one attribute, never past their potential.
 */
export function playReserveRound(club: Club, playedIds: ReadonlySet<string>, rng: SeededRng): ReserveReport | null {
  const c = TUNING.reserves;
  const squad = club.roster.filter((p) => !playedIds.has(p.id) && p.injuryMatches === 0);
  if (squad.length < c.minPlayers) return null;
  const average = squad.reduce((sum, p) => sum + getOverallRating(p), 0) / squad.length;
  const goalsFor = Math.max(4, Math.round(rng.int(10, 18) + (average - 55) / 4));
  const goalsAgainst = rng.int(10, 18);
  // The youth trainer adds up to 20% at a rating of 100.
  const coaching =
    1 + 0.1 * (academyLevel(club) - 1) + 0.1 * partTier(club, 'extraFields') + staffRating(club, 'youth_trainer') / 500;
  const gains: ReserveReport['gains'] = [];
  for (const p of squad) {
    if (!isReserveProspect(p) || getOverallRating(p) >= p.potential) continue;
    if (!rng.chance(c.growthChance * coaching)) continue;
    const key = rng.pick(Object.keys(p.attributes) as Array<keyof PlayerAttributes>);
    if (p.attributes[key] >= 96) continue;
    p.attributes[key] += 1;
    gains.push({ playerId: p.id, attribute: key });
  }
  return { goalsFor, goalsAgainst, playerIds: squad.map((p) => p.id), gains };
}
