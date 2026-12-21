import type { LeagueWorld, SeasonHistoryEntry } from '../types';

/** All-time honours and records of one club, built from the season history. */
export interface ClubHonours {
  clubId: string;
  /** League titles by division level (1 = top division). */
  divisionTitles: Record<number, number>;
  cupWins: number;
  cupRunnerUps: number;
  superCupWins: number;
  promotions: number;
  relegations: number;
}

/** One season in the roll of honour. */
export interface HonourSeason {
  seasonNumber: number;
  divisionChampions: Array<{ division: number; clubId: string }>;
  cupWinnerClubId?: string;
  cupRunnerUpClubId?: string;
  superCupWinnerClubId?: string;
  promotedClubIds: string[];
  relegatedClubIds: string[];
}

/** An all-time scorer entry. */
export interface AllTimeScorer {
  playerId: string;
  playerName: string;
  clubName: string;
  goals: number;
  seasons: number;
}

export interface ClubHonoursSummary {
  clubs: ClubHonours[];
  seasons: HonourSeason[];
  topScorers: AllTimeScorer[];
}

function emptyHonours(clubId: string): ClubHonours {
  return {
    clubId,
    divisionTitles: {},
    cupWins: 0,
    cupRunnerUps: 0,
    superCupWins: 0,
    promotions: 0,
    relegations: 0,
  };
}

/**
 * Builds club honours, the roll of honour and all-time top scorers from the
 * season history. Older history entries (before these fields were stored) are
 * handled as well as possible.
 */
export function buildClubHonours(
  history: readonly SeasonHistoryEntry[],
  world: LeagueWorld,
  topScorerLimit = 10,
): ClubHonoursSummary {
  const byClub = new Map<string, ClubHonours>();
  for (const club of world.clubs) byClub.set(club.id, emptyHonours(club.id));
  const get = (clubId: string) => {
    let entry = byClub.get(clubId);
    if (!entry) {
      entry = emptyHonours(clubId);
      byClub.set(clubId, entry);
    }
    return entry;
  };

  const seasons: HonourSeason[] = [];
  const scorers = new Map<string, AllTimeScorer>();

  for (const entry of [...history].sort((a, b) => a.seasonNumber - b.seasonNumber)) {
    const divisionChampions: Array<{ division: number; clubId: string }> = entry.divisionResults
      ? entry.divisionResults.map((r) => ({ division: r.division, clubId: r.championClubId }))
      : [{ division: 1, clubId: entry.championClubId }];
    for (const champ of divisionChampions) {
      const honours = get(champ.clubId);
      honours.divisionTitles[champ.division] = (honours.divisionTitles[champ.division] ?? 0) + 1;
    }
    if (entry.cupWinnerClubId) get(entry.cupWinnerClubId).cupWins += 1;
    if (entry.cupRunnerUpClubId) get(entry.cupRunnerUpClubId).cupRunnerUps += 1;
    if (entry.superCupWinnerClubId) get(entry.superCupWinnerClubId).superCupWins += 1;
    for (const id of entry.promotedClubIds ?? []) get(id).promotions += 1;
    for (const id of entry.relegatedClubIds ?? []) get(id).relegations += 1;

    seasons.push({
      seasonNumber: entry.seasonNumber,
      divisionChampions,
      cupWinnerClubId: entry.cupWinnerClubId,
      cupRunnerUpClubId: entry.cupRunnerUpClubId,
      superCupWinnerClubId: entry.superCupWinnerClubId,
      promotedClubIds: entry.promotedClubIds ?? [],
      relegatedClubIds: entry.relegatedClubIds ?? [],
    });

    for (const row of entry.topScorers ?? []) {
      const existing = scorers.get(row.playerId);
      if (existing) {
        existing.goals += row.goals;
        existing.seasons += 1;
        existing.playerName = row.playerName;
        existing.clubName = row.clubName;
      } else {
        scorers.set(row.playerId, {
          playerId: row.playerId,
          playerName: row.playerName,
          clubName: row.clubName,
          goals: row.goals,
          seasons: 1,
        });
      }
    }
  }

  return {
    clubs: [...byClub.values()],
    seasons,
    topScorers: [...scorers.values()]
      .sort((a, b) => b.goals - a.goals || a.playerName.localeCompare(b.playerName))
      .slice(0, topScorerLimit),
  };
}
