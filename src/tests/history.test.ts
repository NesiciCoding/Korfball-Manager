import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildClubSeasonRecords,
  buildManagerTrophyCase,
  generateLeagueWorld,
  getLeagueCompetitions,
  getLeagueForClub,
  simulateMatch,
} from '../engine';
import type { Club, Fixture, LeagueWorld, PlayerAttributes, SeasonHistoryEntry } from '../engine';
import { SAVE_VERSION } from '../state/persistence';
import type { SaveGameData } from '../state/persistence';
import { useGameStore } from '../state/gameStore';

function makeSave(save: Partial<SaveGameData> & Pick<SaveGameData, 'world' | 'managedClubId'>): SaveGameData {
  return {
    id: 'save-history-test',
    name: 'History Test',
    managerName: 'Coach',
    currentRound: 1,
    updatedAt: new Date().toISOString(),
    version: SAVE_VERSION,
    seasonPlayerStats: {},
    matchSummaries: {},
    seasonHistory: [],
    transferMarket: [],
    difficulty: 'normal',
    boardConfidence: 60,
    sacked: false,
    seasonStartAttributes: {} as Record<string, PlayerAttributes>,
    onboarding: { squadViewed: true, tacticsSaved: true, firstMatchPlayed: true },
    ...save,
  } as SaveGameData;
}

const historyFixture: SeasonHistoryEntry[] = [
  {
    seasonNumber: 2,
    championClubId: 'club-b',
    awards: [],
    standings: [],
    divisionResults: [{ division: 1, championClubId: 'club-b', runnerUpClubId: 'club-a' }],
    managedClubId: 'club-b',
    managedDivision: 1,
    managedPosition: 1,
    managedPoints: 60,
    boardTargetPosition: 1,
    boardTargetMet: true,
    managedPromoted: false,
    managedRelegated: false,
    cupWinnerClubId: 'club-a',
  },
  {
    seasonNumber: 1,
    championClubId: 'club-b',
    awards: [],
    standings: [],
    divisionResults: [{ division: 2, championClubId: 'club-a' }],
    tables: [
      {
        division: 2,
        standings: [
          { clubId: 'club-a', position: 1, points: 52 },
          { clubId: 'club-c', position: 2, points: 44 },
        ],
      },
    ],
    managedClubId: 'club-a',
    managedDivision: 2,
    managedPosition: 1,
    managedPoints: 52,
    managedTopScorer: { playerId: 'p1', playerName: 'Sam Scorer', goals: 21 },
    boardTargetPosition: 3,
    boardTargetMet: true,
    boardCupTargetRound: 2,
    boardCupTargetMet: false,
    managedPromoted: true,
    managedRelegated: false,
    cupWinnerClubId: 'club-c',
    superCupWinnerClubId: 'club-a',
  },
  {
    seasonNumber: 3,
    championClubId: 'club-b',
    awards: [],
    standings: [],
    managedDivision: 1,
    managedPosition: 4,
    managedPoints: 40,
    boardTargetPosition: 4,
    boardTargetMet: true,
  },
];

describe('Club history and manager trophy case', () => {
  beforeEach(() => {
    useGameStore.setState({ activeSave: null, statusMessage: null, liveFixtureId: null });
  });

  it('builds the season-by-season record of one club', () => {
    const recordsA = buildClubSeasonRecords(historyFixture, 'club-a', 'club-a');
    expect(recordsA.map((r) => r.seasonNumber)).toEqual([1, 3]);
    const first = recordsA[0]!;
    expect(first.division).toBe(2);
    expect(first.position).toBe(1);
    expect(first.points).toBe(52);
    expect(first.topScorer).toEqual({ playerId: 'p1', playerName: 'Sam Scorer', goals: 21 });
    expect(first.boardTargetPosition).toBe(3);
    expect(first.boardTargetMet).toBe(true);
    expect(first.cupTargetRound).toBe(2);
    expect(first.cupTargetMet).toBe(false);
    expect(first.leagueTitle).toBe(true);
    expect(first.promoted).toBe(true);
    expect(first.superCupWinner).toBe(true);
    const third = recordsA[1]!;
    expect(third.division).toBe(1);
    expect(third.position).toBe(4);
    expect(third.points).toBe(40);
    expect(third.topScorer).toBeUndefined();

    const recordsB = buildClubSeasonRecords(historyFixture, 'club-b', 'club-a');
    expect(recordsB.map((r) => r.seasonNumber)).toEqual([2]);
    expect(recordsB[0]!.leagueTitle).toBe(true);
    expect(recordsB[0]!.cupWinner).toBe(false);

    // Legacy entry without managedClubId is excluded without a fallback club.
    expect(buildClubSeasonRecords(historyFixture, 'club-a').map((r) => r.seasonNumber)).toEqual([1]);
  });

  it('builds the manager trophy case across clubs', () => {
    const trophies = buildManagerTrophyCase(historyFixture, 'club-a');
    expect(trophies).toEqual([
      { seasonNumber: 2, type: 'league', clubId: 'club-b', division: 1 },
      { seasonNumber: 1, type: 'league', clubId: 'club-a', division: 2 },
      { seasonNumber: 1, type: 'supercup', clubId: 'club-a' },
    ]);
    // Trophies won by other clubs in a season are not manager trophies.
    expect(trophies.some((t) => t.clubId === 'club-c')).toBe(false);
    expect(trophies.some((t) => t.type === 'cup')).toBe(false);
  });

  it('stores managed club, points and top scorer in the season history', async () => {
    const world: LeagueWorld = generateLeagueWorld(2468);
    const club: Club = world.clubs.find((c) => c.division === 2)!;
    const league = getLeagueForClub(world, club.id);
    const managedFixtures = league.schedule.fixtures
      .filter((f) => f.homeClubId === club.id || f.awayClubId === club.id)
      .sort((a, b) => b.round - a.round);
    const deferred: Fixture = managedFixtures[0]!;
    const clubMap = new Map(world.clubs.map((c) => [c.id, c]));
    // Mark the other league fixtures as played so the season is decided after this match.
    for (const comp of getLeagueCompetitions(world)) {
      for (const f of comp.schedule.fixtures) {
        if (f.id === deferred.id) continue;
        f.played = true;
        f.result = { homeGoals: 1, awayGoals: 0, wentToOvertime: false, seed: 1 };
      }
    }
    const deferredHome = clubMap.get(deferred.homeClubId)!;
    const deferredAway = clubMap.get(deferred.awayClubId)!;
    let finalResult = simulateMatch(deferredHome, deferredAway, { seed: 1, allowDraw: true });
    for (let seed = 1; seed < 80; seed++) {
      const res = simulateMatch(deferredHome, deferredAway, { seed, allowDraw: true });
      const managedGoals = deferred.homeClubId === club.id ? res.homeGoals : res.awayGoals;
      if (managedGoals > 0) {
        finalResult = res;
        break;
      }
    }
    deferred.played = true;
    deferred.result = {
      homeGoals: finalResult.homeGoals,
      awayGoals: finalResult.awayGoals,
      wentToOvertime: finalResult.wentToOvertime,
      seed: finalResult.seed,
    };
    const save = makeSave({
      world,
      managedClubId: club.id,
      boardTargetPosition: 5,
      boardCupTargetRound: 2,
    });
    useGameStore.setState({ activeSave: save, statusMessage: null });

    await useGameStore.getState().recordCompletedMatch(deferred.id, finalResult);
    const history = useGameStore.getState().activeSave!.seasonHistory ?? [];
    const entry = history.find((h) => h.seasonNumber === world.seasonNumber);
    expect(entry).toBeDefined();
    expect(entry!.managedClubId).toBe(club.id);
    expect(entry!.managedPoints).toBeGreaterThanOrEqual(0);
    expect(entry!.managedPoints).toBe(
      entry!.standings?.find((row) => row.clubId === club.id)?.points,
    );
    expect(entry!.tables?.find((t) => t.division === 2)?.standings.find((r) => r.clubId === club.id)?.points).toBe(
      entry!.managedPoints,
    );
    // The club scored goals during the season, so it has a top scorer.
    expect(entry!.managedTopScorer).toBeDefined();
    expect(entry!.managedTopScorer!.goals).toBeGreaterThan(0);
    expect(entry!.managedTopScorer!.playerName.length).toBeGreaterThan(0);
  }, 30_000);
});
