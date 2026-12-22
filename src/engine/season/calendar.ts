import type { SeededRng } from '../rng';
import { partTier, weatherEffects } from './venue';
import type { Weather } from '../types';
import { TUNING } from '../tuning';
import { practiseTactics } from '../familiarity';
import type { Club, LeagueWorld, MatchResult } from '../types';
import { getLeagueForClub } from './competitions';

/** The league round after which the winter break falls. */
export function winterBreakAfterRound(totalRounds: number): number {
  return Math.floor(totalRounds / 2);
}

/** Before the first match of the season: the preseason window. */
export function isPreseason(world: LeagueWorld, clubId: string): boolean {
  return getLeagueForClub(world, clubId).schedule.fixtures.every((f) => !f.played);
}

/** The season is over once the league (and its playoffs, when it has them) is decided. */
export function isSeasonOver(world: LeagueWorld, clubId: string): boolean {
  const comp = getLeagueForClub(world, clubId);
  const s = comp.schedule;
  if (!s.fixtures.every((f) => f.played)) return false;
  return comp.division > 1 || !!s.playoffs?.championClubId;
}

/** Building work and tenure changes are only allowed outside the playing season. */
export function isOffSeason(world: LeagueWorld, clubId: string): boolean {
  return isPreseason(world, clubId) || isSeasonOver(world, clubId);
}

/**
 * Applies a friendly to the managed club: match fitness (form and morale), a fitness cost,
 * a small injury risk and a little income. Returns the names of injured players.
 */
/** Gate of a friendly on the outdoor field: bad weather keeps people away, a field stand draws more. */
export function friendlyIncome(club: Pick<Club, 'venue'>, weather: Weather): number {
  const c = TUNING.calendar;
  const gate = c.friendlyIncome + partTier(club, 'fieldStand') * c.friendlyStandIncome;
  return Math.round(gate * c.friendlyWeatherGate[weather] * 10) / 10;
}

export function applyFriendly(
  club: Club,
  result: MatchResult,
  rng: SeededRng,
  weather: Weather = 'dry',
): string[] {
  const c = TUNING.calendar;
  const injured: string[] = [];
  practiseTactics(club, club.defaultTactics, TUNING.familiarity.friendlyGain);
  for (const p of club.roster) {
    const stats = result.playerStats[p.id];
    if (!stats || stats.secondsPlayed === 0) continue;
    p.fitness = Math.max(25, p.fitness - c.friendlyFitnessCost);
    p.form = Math.min(95, p.form + c.friendlyFormGain);
    p.morale = Math.min(100, p.morale + 1);
    if (rng.chance(c.friendlyInjuryRisk * weatherEffects(club, weather).injuryMultiplier)) {
      p.injuryMatches = 1;
      injured.push(`${p.firstName} ${p.lastName}`);
    }
  }
  club.budget = Math.round(((club.budget ?? 0) + friendlyIncome(club, weather)) * 10) / 10;
  return injured;
}

/** Winter break rest for one club: fitness returns and injuries heal by one match. */
export function applyWinterRest(club: Club): void {
  for (const p of club.roster) {
    p.fitness = Math.min(100, p.fitness + TUNING.calendar.winterRecovery);
    p.injuryMatches = Math.max(0, p.injuryMatches - 1);
  }
}

/** Optional mid-season training camp: morale and form lift, and young players may improve. */
export function applyTrainingCamp(club: Club, rng: SeededRng): Club {
  const c = TUNING.calendar;
  return {
    ...club,
    budget: Math.round(((club.budget ?? 0) - c.campCost) * 10) / 10,
    roster: club.roster.map((p) => {
      const attributes = { ...p.attributes };
      if (p.age <= 24 && rng.chance(c.campGrowthChance)) {
        attributes.teamwork = Math.min(96, attributes.teamwork + 1);
      }
      return { ...p, attributes, morale: Math.min(100, p.morale + 4), form: Math.min(95, p.form + 3) };
    }),
  };
}
