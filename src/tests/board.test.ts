import { beforeEach, describe, expect, it } from 'vitest';
import {
  activeBoardPromiseCount,
  advanceWorldToNextSeason,
  boardPromiseLabel,
  canRequestBoardSupport,
  createBoardPromise,
  cupReachedRound,
  evaluateBoardPromises,
  generateLeagueWorld,
  getBoardCupTarget,
  getCupCompetition,
  getLeagueCompetitions,
  resolveBoardRequest,
  SeededRng,
  TUNING,
} from '../engine';
import type { BoardRequestRecord, Club, CupCompetition, PlayerAttributes } from '../engine';
import { migrateSave, SAVE_VERSION } from '../state/persistence';
import type { SaveGameData } from '../state/persistence';
import { useGameStore } from '../state/gameStore';

function makeSave(world: ReturnType<typeof generateLeagueWorld>, club: Club): SaveGameData {
  return {
    id: 'save-board-test',
    name: 'Board Test',
    managerName: 'Coach',
    managedClubId: club.id,
    currentRound: 1,
    updatedAt: new Date().toISOString(),
    version: SAVE_VERSION,
    world,
    seasonPlayerStats: {},
    matchSummaries: {},
    seasonHistory: [],
    transferMarket: [],
    difficulty: 'normal',
    boardTargetPosition: 5,
    boardCupTargetRound: getBoardCupTarget(club),
    boardConfidence: 60,
    sacked: false,
    seasonStartAttributes: {} as Record<string, PlayerAttributes>,
  };
}

function fakeCup(rounds: number[], clubId: string): CupCompetition {
  return {
    id: 'cup-test',
    name: 'Test Cup',
    kind: 'cup',
    seasonNumber: 1,
    cup: {
      totalRounds: rounds.length,
      byes: [],
      rounds: rounds.map((round) => ({
        round,
        name: `Round ${round}`,
        leagueRound: round,
        fixtures: [
          {
            id: `cup-test-${round}`,
            round,
            stage: 'cup',
            homeClubId: clubId,
            awayClubId: 'other-club',
            played: false,
          },
        ],
      })),
    },
  };
}

describe('Board requests and promises', () => {
  beforeEach(() => {
    useGameStore.setState({ activeSave: null, statusMessage: null, liveFixtureId: null });
  });

  it('accepts requests at high confidence and attaches a harder target when confidence is shaky', () => {
    const world = generateLeagueWorld(2026);
    const club = world.clubs[0]!;
    const accepted = resolveBoardRequest({
      kind: 'transfer_budget',
      club,
      confidence: TUNING.board.requestConfidenceTrust + 5,
      requests: [],
      seasonNumber: 1,
    });
    expect(accepted.accepted).toBe(true);
    expect(accepted.grantedBudget).toBe(TUNING.board.requestGrant.transfer_budget);
    expect(accepted.harderTarget).toBe(false);
    expect(accepted.record.outcome).toBe('accepted');

    const conditional = resolveBoardRequest({
      kind: 'wage_budget',
      club,
      confidence: TUNING.board.requestConfidenceCondition + 1,
      requests: [],
      seasonNumber: 1,
    });
    expect(conditional.accepted).toBe(true);
    expect(conditional.harderTarget).toBe(true);
    expect(conditional.record.condition).toBe('harder_target');
    expect(conditional.record.outcome).toBe('accepted_with_condition');

    const declined = resolveBoardRequest({
      kind: 'transfer_budget',
      club,
      confidence: TUNING.board.requestConfidenceCondition - 1,
      requests: [],
      seasonNumber: 1,
    });
    expect(declined.accepted).toBe(false);
    expect(declined.grantedBudget).toBe(0);
    expect(declined.record.outcome).toBe('declined');
  });

  it('limits requests per season, blocks repeats and refuses facility funding at max level', () => {
    const world = generateLeagueWorld(2026);
    const club = world.clubs[0]!;
    const accepted = resolveBoardRequest({
      kind: 'transfer_budget',
      club,
      confidence: 80,
      requests: [],
      seasonNumber: 1,
    }).record;
    const requests: BoardRequestRecord[] = [accepted];
    expect(canRequestBoardSupport(requests, 1, 'transfer_budget').ok).toBe(false);
    expect(canRequestBoardSupport(requests, 2, 'transfer_budget').ok).toBe(true);

    requests.push(
      resolveBoardRequest({ kind: 'youth_investment', club, confidence: 80, requests, seasonNumber: 1 }).record,
    );
    expect(canRequestBoardSupport(requests, 1, 'wage_budget').ok).toBe(false);
    const overLimit = resolveBoardRequest({
      kind: 'wage_budget',
      club,
      confidence: 80,
      requests,
      seasonNumber: 1,
    });
    expect(overLimit.accepted).toBe(false);

    const maxed: Pick<Club, 'facilityLevel' | 'tier'> = { facilityLevel: TUNING.economy.facilityMaxLevel, tier: club.tier };
    const noFunding = resolveBoardRequest({
      kind: 'facility_funding',
      club: maxed,
      confidence: 80,
      requests: [],
      seasonNumber: 1,
    });
    expect(noFunding.accepted).toBe(false);
  });

  it('evaluates promises at season end and moves board confidence', () => {
    const world = generateLeagueWorld(77);
    const club = structuredClone(world.clubs[0]!);
    const young = club.roster.filter((p) => p.age <= TUNING.board.promiseYoungMaxAge);
    expect(young.length).toBeGreaterThan(0);
    const youngId = young[0]!.id;

    const youngPromise = createBoardPromise('young_player_minutes', 1);
    const cupPromise = createBoardPromise('cup_round', 1, { targetRound: 2 });
    expect(youngPromise.targetMatches).toBe(TUNING.board.promiseYoungMatches);
    expect(boardPromiseLabel(cupPromise)).toContain('cup round 2');

    const stats = { [youngId]: { matches: TUNING.board.promiseYoungMatches } };
    const cup: CupCompetition = fakeCup([1, 2], club.id);
    expect(cupReachedRound(cup, club.id)).toBe(2);

    const keptEval = evaluateBoardPromises([youngPromise, cupPromise], {
      seasonNumber: 1,
      club,
      seasonPlayerStats: stats,
      cup,
    });
    expect(keptEval.kept).toBe(2);
    expect(keptEval.failed).toBe(0);
    expect(keptEval.confidenceDelta).toBe(2 * TUNING.board.promiseKeptConfidence);
    expect(keptEval.promises.every((p) => p.status === 'kept')).toBe(true);
    expect(keptEval.results).toHaveLength(2);

    const failedEval = evaluateBoardPromises([youngPromise, cupPromise], {
      seasonNumber: 1,
      club,
      seasonPlayerStats: {},
      cup: fakeCup([1], club.id),
    });
    expect(failedEval.kept).toBe(0);
    expect(failedEval.failed).toBe(2);
    expect(failedEval.confidenceDelta).toBe(2 * TUNING.board.promiseFailedConfidence);
    expect(failedEval.promises.every((p) => p.status === 'failed')).toBe(true);
  });

  it('handles board requests and promises through the store', async () => {
    const world = generateLeagueWorld(505);
    const club = world.clubs[0]!;
    useGameStore.setState({ activeSave: makeSave(world, club), statusMessage: null });

    const targetBefore = useGameStore.getState().getBoardTargetPosition();
    const res = await useGameStore.getState().requestBoardSupport('facility_funding');
    expect(res.ok).toBe(true);
    const after = useGameStore.getState().activeSave!;
    const afterClub = after.world.clubs.find((c) => c.id === club.id)!;
    expect(afterClub.budget).toBe((club.budget ?? 0) + (TUNING.board.requestGrant.facility_funding ?? 0));
    expect(after.boardTargetPosition).toBe(Math.max(1, targetBefore - 1));
    expect(after.boardRequestsUsed).toBe(1);
    expect(after.boardRequests).toHaveLength(1);
    expect(after.boardTargetPosition).toBeLessThanOrEqual(targetBefore);

    const repeat = await useGameStore.getState().requestBoardSupport('facility_funding');
    expect(repeat.ok).toBe(false);

    const second = await useGameStore.getState().requestBoardSupport('youth_investment');
    expect(second.ok).toBe(true);
    const third = await useGameStore.getState().requestBoardSupport('transfer_budget');
    expect(third.ok).toBe(false);
    expect(useGameStore.getState().activeSave!.boardRequestsUsed).toBe(2);

    const promise = await useGameStore.getState().makeBoardPromise('cup_round', { targetRound: 2 });
    expect(promise.ok).toBe(true);
    const dup = await useGameStore.getState().makeBoardPromise('cup_round', { targetRound: 2 });
    expect(dup.ok).toBe(false);
    const secondPromise = await useGameStore.getState().makeBoardPromise('young_player_minutes');
    expect(secondPromise.ok).toBe(true);
    expect(activeBoardPromiseCount(useGameStore.getState().activeSave!.boardPromises!, 1)).toBe(
      TUNING.board.maxActivePromises,
    );
    const thirdPromise = await useGameStore.getState().makeBoardPromise('young_player_minutes');
    expect(thirdPromise.ok).toBe(false);
  });

  it('migrates old saves with board request and promise defaults', () => {
    const world = generateLeagueWorld(909);
    const club = world.clubs[0]!;
    const oldSave = makeSave(world, club);
    delete oldSave.boardRequests;
    delete oldSave.boardPromises;
    delete oldSave.boardRequestsSeason;
    delete oldSave.boardRequestsUsed;
    oldSave.version = 11;
    const migrated = migrateSave(oldSave);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.boardRequests).toEqual([]);
    expect(migrated.boardPromises).toEqual([]);
    expect(migrated.boardRequestsSeason).toBe(world.seasonNumber);
    expect(migrated.boardRequestsUsed).toBe(0);
  });

  it('keeps the new world and cup helpers working with the existing engine', () => {
    const world = generateLeagueWorld(303);
    const league = getLeagueCompetitions(world)[0]!;
    expect(league.schedule.fixtures.length).toBeGreaterThan(0);
    const cup = getCupCompetition(world)!;
    expect(cupReachedRound(cup, world.clubs[0]!.id)).toBeGreaterThanOrEqual(0);
    const next = advanceWorldToNextSeason(world, new SeededRng(123));
    expect(next.world.seasonNumber).toBe(2);
  });
});
