import type { SuperCupCompetition } from '../types';

export const SUPER_CUP_COMPETITION_ID = 'super-cup';

/**
 * Creates the season opener between the league champion and the cup winner.
 * Returns null when there is no champion, no cup winner, or when the same
 * club won both.
 */
export function createSuperCup(
  leagueChampionId: string | undefined,
  cupWinnerId: string | undefined,
  seasonNumber: number,
): SuperCupCompetition | null {
  if (!leagueChampionId || !cupWinnerId || leagueChampionId === cupWinnerId) return null;
  return {
    id: SUPER_CUP_COMPETITION_ID,
    name: 'Super Cup',
    kind: 'supercup',
    seasonNumber,
    fixture: {
      id: `s${seasonNumber}-supercup`,
      round: 0,
      stage: 'supercup',
      homeClubId: leagueChampionId,
      awayClubId: cupWinnerId,
      label: 'Super Cup',
      played: false,
    },
  };
}
