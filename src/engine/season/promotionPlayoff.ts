import { TUNING } from '../tuning';
import type { Fixture, LeagueWorld, PromotionPlayoffCompetition } from '../types';
import { getLeagueCompetitions, getPromotionPlayoffCompetition } from './competitions';
import { computeStandings } from './standings';

export const PROMOTION_PLAYOFF_COMPETITION_ID = 'promotion-playoff';

/** Winner of a played promotion play-off fixture. */
export function promotionPlayoffWinner(fixture: Fixture): string | undefined {
  if (!fixture.played || !fixture.result) return undefined;
  return fixture.result.homeGoals > fixture.result.awayGoals ? fixture.homeClubId : fixture.awayClubId;
}

/**
 * Creates the promotion play-off when both divisions have finished their
 * regular season: the third-last club of the higher division hosts the highest
 * club below the automatic promotion spots of the lower division.
 * Returns the new competition, or null when it cannot be made.
 */
export function createPromotionPlayoff(world: LeagueWorld): PromotionPlayoffCompetition | null {
  if (!TUNING.competition.promotionPlayoff) return null;
  const leagues = getLeagueCompetitions(world).filter((c) => c.schedule.fixtures.length > 0);
  if (leagues.length < 2) return null;
  const upper = leagues[0]!;
  const lower = leagues.find((c) => c.division === upper.division + 1);
  if (!lower) return null;
  if (!upper.schedule.fixtures.every((f) => f.played) || !lower.schedule.fixtures.every((f) => f.played)) {
    return null;
  }
  const spots = TUNING.competition.promotionSpots;
  const upperIds = world.clubs.filter((c) => c.division === upper.division).map((c) => c.id);
  const lowerIds = world.clubs.filter((c) => c.division === lower.division).map((c) => c.id);
  const upperTable = computeStandings(upperIds, upper.schedule.fixtures);
  const lowerTable = computeStandings(lowerIds, lower.schedule.fixtures);
  const upperClub = upperTable[upperTable.length - spots - 1];
  const lowerClub = lowerTable[spots];
  if (!upperClub || !lowerClub || upperClub.clubId === lowerClub.clubId) return null;
  const round = Math.max(upper.schedule.totalRegularRounds, lower.schedule.totalRegularRounds) + 1;
  return {
    id: PROMOTION_PLAYOFF_COMPETITION_ID,
    name: 'Promotion Play-off',
    kind: 'promotion_playoff',
    seasonNumber: world.seasonNumber,
    fixture: {
      id: `s${world.seasonNumber}-promotion-playoff`,
      round,
      stage: 'promotion_playoff',
      homeClubId: upperClub.clubId,
      awayClubId: lowerClub.clubId,
      label: 'Promotion Play-off',
      played: false,
    },
  };
}

/** Adds the promotion play-off to the world once, when both divisions are done. */
export function ensurePromotionPlayoff(world: LeagueWorld): PromotionPlayoffCompetition | null {
  const existing = getPromotionPlayoffCompetition(world);
  if (existing) return existing;
  const created = createPromotionPlayoff(world);
  if (created) world.competitions.push(created);
  return created;
}
