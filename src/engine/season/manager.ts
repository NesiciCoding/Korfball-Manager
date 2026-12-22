import { clamp, SeededRng } from '../rng';
import { classOfTeam, teamName } from '../generator/pyramidWorld';
import { CAREER_RANK, economyLevel } from './pyramid/levels';
import { PYRAMID, type ClassId } from './pyramid/structure';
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
  classId: ClassId;
  className: string;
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

/** Career rank of the class the team plays in now. */
function rankOfTeam(world: LeagueWorld, teamId: string): number {
  const classId = classOfTeam(world.pyramid, teamId);
  return classId ? CAREER_RANK[classId] : 1;
}

/**
 * Jobs on offer at the end of a season, anywhere in the pyramid. A manager with
 * enough reputation gets offers one or two career steps up. A sacked manager is
 * offered jobs below the old one. The new job starts next season.
 */
export function generateJobOffers(
  record: ManagerCareerRecord,
  world: LeagueWorld,
  currentTeamId: string,
  options: { sacked?: boolean } = {},
): JobOffer[] {
  const m = TUNING.manager;
  const current = rankOfTeam(world, currentTeamId);
  const currentClub = world.pyramid.teams.find((t) => t.id === currentTeamId)?.clubId;
  const eligible = PYRAMID.filter((c) => {
    const rank = CAREER_RANK[c.id];
    if (options.sacked) return rank === Math.max(1, current - 1) || rank === Math.max(1, current - 2);
    return (
      rank > current &&
      rank <= current + 2 &&
      record.reputation >= m.offerReputationBase + rank * m.offerReputationPerRank
    );
  }).sort((a, b) => CAREER_RANK[b.id] - CAREER_RANK[a.id]);
  const rng = new SeededRng((world.seed ^ Math.imul(world.seasonNumber, 0x6c078965)) >>> 0);
  const teams = new Map(world.pyramid.teams.map((t) => [t.id, t]));
  const offers: JobOffer[] = [];
  for (const c of rng.shuffle([...eligible]).slice(0, m.maxJobOffers)) {
    const ids = world.pyramid.poules[c.id].flat().filter((id) => teams.get(id)!.clubId !== currentClub);
    const team = teams.get(rng.pick(ids))!;
    offers.push({
      clubId: team.id,
      clubName: teamName(team),
      division: economyLevel(c.id),
      tier: Math.max(1, Math.min(5, Math.round((team.strength - 54) / 4.5))),
      seasonNumber: world.seasonNumber,
      classId: c.id,
      className: c.name,
    });
  }
  return offers.sort((a, b) => CAREER_RANK[b.classId] - CAREER_RANK[a.classId]);
}
