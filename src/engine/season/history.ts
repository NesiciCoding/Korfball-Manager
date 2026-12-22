import type { SeasonHistoryEntry } from '../types';

/** One season in the record of the managed club. */
export interface ClubSeasonRecord {
  seasonNumber: number;
  division?: number;
  position?: number;
  points?: number;
  topScorer?: { playerId: string; playerName: string; goals: number };
  boardTargetPosition?: number;
  boardTargetMet?: boolean;
  cupTargetRound?: number;
  cupTargetMet?: boolean;
  leagueTitle: boolean;
  cupWinner: boolean;
  continentalCupWinner: boolean;
  superCupWinner: boolean;
  promoted: boolean;
  relegated: boolean;
}

/** One trophy in the manager career trophy case. */
export interface ManagerTrophy {
  seasonNumber: number;
  type: 'league' | 'cup' | 'continental' | 'supercup';
  clubId?: string;
  division?: number;
}

/**
 * Builds the season-by-season record of a club from the season history.
 * Older history entries without a managed club id fall back to legacyClubId.
 */
export function buildClubSeasonRecords(
  history: readonly SeasonHistoryEntry[],
  clubId: string,
  legacyClubId?: string,
): ClubSeasonRecord[] {
  const records: ClubSeasonRecord[] = [];
  for (const entry of [...history].sort((a, b) => a.seasonNumber - b.seasonNumber)) {
    const managedId = entry.managedClubId ?? legacyClubId;
    if (managedId !== clubId) continue;
    const table = entry.tables?.find((t) => t.division === entry.managedDivision);
    const tableRow =
      table?.standings.find((row) => row.clubId === clubId) ??
      entry.standings?.find((row) => row.clubId === clubId);
    const division = entry.managedDivision ?? table?.division;
    const position = entry.managedPosition ?? tableRow?.position;
    const points = entry.managedPoints ?? tableRow?.points;
    const leagueTitle = entry.divisionResults
      ? entry.divisionResults.some((r) => r.division === division && r.championClubId === clubId)
      : division === 1 && entry.championClubId === clubId;
    const promoted =
      entry.managedPromoted !== undefined
        ? entry.managedPromoted
        : (entry.promotedClubIds?.includes(clubId) ?? false);
    const relegated =
      entry.managedRelegated !== undefined
        ? entry.managedRelegated
        : (entry.relegatedClubIds?.includes(clubId) ?? false);
    records.push({
      seasonNumber: entry.seasonNumber,
      division,
      position,
      points,
      topScorer: entry.managedTopScorer,
      boardTargetPosition: entry.boardTargetPosition,
      boardTargetMet: entry.boardTargetMet,
      cupTargetRound: entry.boardCupTargetRound,
      cupTargetMet: entry.boardCupTargetMet,
      leagueTitle,
      cupWinner: entry.cupWinnerClubId === clubId,
      continentalCupWinner: entry.continentalCupWinnerClubId === clubId,
      superCupWinner: entry.superCupWinnerClubId === clubId,
      promoted,
      relegated,
    });
  }
  return records;
}

/**
 * Builds the list of trophies won by the manager from the season history.
 * Older history entries without a managed club id fall back to legacyClubId.
 */
export function buildManagerTrophyCase(
  history: readonly SeasonHistoryEntry[],
  legacyClubId?: string,
): ManagerTrophy[] {
  const trophies: ManagerTrophy[] = [];
  for (const entry of history) {
    const managedId = entry.managedClubId ?? legacyClubId;
    if (!managedId) continue;
    if (entry.divisionResults) {
      for (const row of entry.divisionResults) {
        if (row.championClubId === managedId) {
          trophies.push({
            seasonNumber: entry.seasonNumber,
            type: 'league',
            clubId: managedId,
            division: row.division,
          });
        }
      }
    } else if (entry.championClubId === managedId) {
      trophies.push({ seasonNumber: entry.seasonNumber, type: 'league', clubId: managedId, division: 1 });
    }
    if (entry.cupWinnerClubId === managedId) {
      trophies.push({ seasonNumber: entry.seasonNumber, type: 'cup', clubId: managedId });
    }
    if (entry.continentalCupWinnerClubId === managedId) {
      trophies.push({ seasonNumber: entry.seasonNumber, type: 'continental', clubId: managedId });
    }
    if (entry.superCupWinnerClubId === managedId) {
      trophies.push({ seasonNumber: entry.seasonNumber, type: 'supercup', clubId: managedId });
    }
  }
  return trophies.sort(
    (a, b) => b.seasonNumber - a.seasonNumber || a.type.localeCompare(b.type),
  );
}
