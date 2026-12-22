import { clamp } from '../rng';
import { TUNING } from '../tuning';
import type { LeagueWorld } from '../types';

/** Career record and reputation of the manager. */
export interface ManagerCareerRecord {
  /** Reputation score (0-100). Bigger clubs offer jobs when it is high enough. */
  reputation: number;
  seasons: number;
  leagueTitles: number;
  cupWins: number;
  continentalWins: number;
  superCupWins: number;
  promotions: number;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
}

/** A job offer from a bigger club, valid at the end of a season. */
export interface JobOffer {
  clubId: string;
  clubName: string;
  division: number;
  tier: number;
  seasonNumber: number;
}

export type ManagerMatchOutcome = 'win' | 'draw' | 'loss';

export interface ManagerSeasonResult {
  leagueTargetMet?: boolean;
  cupTargetMet?: boolean;
  leagueTitle?: boolean;
  cupWin?: boolean;
  continentalWin?: boolean;
  superCupWin?: boolean;
  promoted?: boolean;
}

function roundReputation(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Starting career record for a new manager at a club of the given tier. */
export function createManagerCareer(clubTier: number): ManagerCareerRecord {
  const m = TUNING.manager;
  return {
    reputation: clamp(roundReputation(m.startReputationBase + clubTier * m.startReputationPerTier), 0, 100),
    seasons: 0,
    leagueTitles: 0,
    cupWins: 0,
    continentalWins: 0,
    superCupWins: 0,
    promotions: 0,
    matches: 0,
    wins: 0,
    draws: 0,
    losses: 0,
  };
}

/** Adds one played match to the manager record and reputation. */
export function applyManagerMatch(
  record: ManagerCareerRecord,
  outcome: ManagerMatchOutcome,
): ManagerCareerRecord {
  const m = TUNING.manager;
  const delta = outcome === 'win' ? m.reputationWin : outcome === 'draw' ? m.reputationDraw : m.reputationLoss;
  return {
    ...record,
    matches: record.matches + 1,
    wins: record.wins + (outcome === 'win' ? 1 : 0),
    draws: record.draws + (outcome === 'draw' ? 1 : 0),
    losses: record.losses + (outcome === 'loss' ? 1 : 0),
    reputation: clamp(roundReputation(record.reputation + delta), 0, 100),
  };
}

/** Adds one finished season to the manager record: targets met, trophies and promotion. */
export function applyManagerSeason(
  record: ManagerCareerRecord,
  result: ManagerSeasonResult,
): ManagerCareerRecord {
  const m = TUNING.manager;
  let rep = record.reputation;
  if (result.leagueTargetMet) rep += m.reputationLeagueTargetMet;
  if (result.cupTargetMet) rep += m.reputationCupTargetMet;
  if (result.leagueTitle) rep += m.reputationLeagueTitle;
  if (result.cupWin) rep += m.reputationCupWin;
  if (result.continentalWin) rep += m.reputationContinentalWin;
  if (result.superCupWin) rep += m.reputationSuperCupWin;
  if (result.promoted) rep += m.reputationPromotion;
  return {
    ...record,
    seasons: record.seasons + 1,
    leagueTitles: record.leagueTitles + (result.leagueTitle ? 1 : 0),
    cupWins: record.cupWins + (result.cupWin ? 1 : 0),
    continentalWins: record.continentalWins + (result.continentalWin ? 1 : 0),
    superCupWins: record.superCupWins + (result.superCupWin ? 1 : 0),
    promotions: record.promotions + (result.promoted ? 1 : 0),
    reputation: clamp(roundReputation(rep), 0, 100),
  };
}

/** Win rate of the manager (0 when no matches have been played). */
export function managerWinRate(record: ManagerCareerRecord): number {
  return record.matches > 0 ? record.wins / record.matches : 0;
}

/**
 * Finds bigger clubs that offer the manager a job at the end of a season.
 * A club must play in the same or a higher division, have a higher strength tier
 * than the current club, and accept the manager's reputation (the bigger the step
 * up, the higher the reputation needed). Returns at most maxJobOffers clubs.
 */
export function generateJobOffers(
  record: ManagerCareerRecord,
  world: LeagueWorld,
  currentClubId: string,
): JobOffer[] {
  const current = world.clubs.find((c) => c.id === currentClubId);
  if (!current) return [];
  const m = TUNING.manager;
  return world.clubs
    .filter(
      (club) =>
        club.id !== current.id &&
        club.tier > current.tier &&
        club.division <= current.division &&
        record.reputation >=
          m.offerReputationBase + (club.tier - current.tier) * m.offerReputationPerTierDiff,
    )
    .sort((a, b) => b.tier - a.tier || a.division - b.division || a.name.localeCompare(b.name))
    .slice(0, m.maxJobOffers)
    .map((club) => ({
      clubId: club.id,
      clubName: club.name,
      division: club.division,
      tier: club.tier,
      seasonNumber: world.seasonNumber,
    }));
}
