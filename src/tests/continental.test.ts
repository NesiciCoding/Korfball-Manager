import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildClubSeasonRecords,
  buildManagerTrophyCase,
  createManagerCareer,
  findClubById,
  generateLeagueWorld,
  getContinentalCupCompetition,
  getCupCompetition,
  getLeagueForClub,
  getLeagueCompetitions,
  listCompetitionFixtures,
  payContinentalPrize,
  payContinentalRoundPrizes,
  progressContinentalCup,
  selectContinentalParticipants,
  simulateMatch,
  TUNING,
} from '../engine';
import type { Club, Fixture, LeagueWorld, PlayerAttributes } from '../engine';
import { SAVE_VERSION } from '../state/persistence';
import type { SaveGameData } from '../state/persistence';
import { useGameStore } from '../state/gameStore';

function makeSave(save: Partial<SaveGameData> & Pick<SaveGameData, 'world' | 'managedClubId'>): SaveGameData {
  return {
    id: 'save-continental-test',
    name: 'Continental Test',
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

describe('Continental Cup', () => {
  beforeEach(() => {
    useGameStore.setState({ activeSave: null, statusMessage: null, liveFixtureId: null });
  });

  it('draws a 16-club knockout with domestic qualifiers and international guests', () => {
    const world = generateLeagueWorld(2468);
    const international = world.internationalClubs ?? [];
    expect(international).toHaveLength(8);
    for (const club of international) {
      expect(club.division).toBe(0);
      expect(club.country).toBeTruthy();
      expect(world.clubs.some((c) => c.id === club.id)).toBe(false);
      expect(club.roster.filter((p) => p.gender === 'M' && p.injuryMatches === 0).length).toBeGreaterThanOrEqual(4);
      expect(club.roster.filter((p) => p.gender === 'F' && p.injuryMatches === 0).length).toBeGreaterThanOrEqual(4);
    }

    const comp = getContinentalCupCompetition(world)!;
    expect(comp).toBeDefined();
    expect(comp.kind).toBe('continental_cup');
    expect(comp.name).toBe('Continental Cup');
    expect(comp.cup.totalRounds).toBe(4);
    expect(comp.cup.byes).toHaveLength(0);

    const round1 = comp.cup.rounds[0]!;
    expect(round1.fixtures).toHaveLength(8);
    const participantIds = round1.fixtures.flatMap((f) => [f.homeClubId, f.awayClubId]);
    expect(new Set(participantIds).size).toBe(16);
    expect(participantIds.filter((id) => id.startsWith('intl-'))).toHaveLength(8);
    for (const id of participantIds) expect(findClubById(world, id)).toBeDefined();
    expect(round1.leagueRound).toBeGreaterThanOrEqual(1);
    expect(round1.leagueRound).toBeLessThanOrEqual(18);

    const fixtures = listCompetitionFixtures(comp);
    expect(fixtures).toHaveLength(8); // Round of 16; later rounds are drawn on completion
    expect(fixtures.every((f) => f.stage === 'continental_cup')).toBe(true);
  });

  it('selects the top domestic clubs and includes the cup winner when needed', () => {
    const world = generateLeagueWorld(123);
    const picks = selectContinentalParticipants(world);
    expect(picks).toHaveLength(8);
    expect(new Set(picks).size).toBe(8);
    expect(picks.every((id) => world.clubs.some((c) => c.id === id))).toBe(true);

    // The top 6 of Division 1 and top 2 of Division 2 by tier qualify before any match is played.
    const d1Top = world.clubs
      .filter((c) => c.division === 1)
      .sort((a, b) => b.tier - a.tier || a.name.localeCompare(b.name))
      .slice(0, 6)
      .map((c) => c.id);
    const d2Top = world.clubs
      .filter((c) => c.division === 2)
      .sort((a, b) => b.tier - a.tier || a.name.localeCompare(b.name))
      .slice(0, 2)
      .map((c) => c.id);
    expect(picks).toEqual(expect.arrayContaining([...d1Top, ...d2Top]));

    // A cup winner from outside the league qualifiers takes the last ticket.
    const cup = getCupCompetition(world)!;
    const outsider = world.clubs.find((c) => !picks.includes(c.id))!;
    cup.cup.winnerClubId = outsider.id;
    const withCupWinner = selectContinentalParticipants(world);
    expect(withCupWinner).toHaveLength(8);
    expect(withCupWinner).toContain(outsider.id);
    expect(new Set(withCupWinner).size).toBe(8);
  });

  it('plays all rounds to a winner and pays the bigger continental prizes once', () => {
    const world = generateLeagueWorld(777);
    const comp = getContinentalCupCompetition(world)!;
    const before = new Map(world.clubs.map((c) => [c.id, c.budget ?? 0]));
    let matchCount = 0;
    progressContinentalCup(comp, 1, 18, 18, (f: Fixture) => {
      const home = findClubById(world, f.homeClubId)!;
      const away = findClubById(world, f.awayClubId)!;
      const res = simulateMatch(home, away, { seed: 5000 + matchCount++, allowDraw: false });
      f.played = true;
      f.result = {
        homeGoals: res.homeGoals,
        awayGoals: res.awayGoals,
        wentToOvertime: res.wentToOvertime,
        seed: res.seed,
      };
    });
    expect(comp.cup.rounds).toHaveLength(4);
    expect(comp.cup.rounds.every((r) => r.fixtures.every((f) => f.played))).toBe(true);
    expect(comp.cup.winnerClubId).toBeDefined();
    expect(matchCount).toBe(15);

    const roundPayments = payContinentalRoundPrizes(world, comp);
    expect(roundPayments).toHaveLength(14); // 8 Round of 16 + 4 Quarter-final + 2 Semi-final winners
    expect(comp.cup.paidRounds).toEqual([1, 2, 3]);
    expect(payContinentalRoundPrizes(world, comp)).toEqual([]);

    const final = payContinentalPrize(world, comp);
    expect(final).not.toBeNull();
    expect(final!.winnerPrize).toBe(TUNING.economy.continentalCup.winnerPrize);
    expect(final!.runnerUpPrize).toBe(TUNING.economy.continentalCup.runnerUpPrize);
    expect(TUNING.economy.continentalCup.winnerPrize).toBeGreaterThan(TUNING.economy.cupWinnerPrize);
    expect(comp.cup.winnerPrizePaid).toBe(true);
    expect(payContinentalPrize(world, comp)).toBeNull();

    // Domestic clubs received the prize money; international guests do not change domestic budgets.
    let expectedIncrease = 0;
    for (const payment of roundPayments) {
      if (world.clubs.some((c) => c.id === payment.clubId)) expectedIncrease += payment.amount;
    }
    if (world.clubs.some((c) => c.id === final!.winnerClubId)) expectedIncrease += final!.winnerPrize;
    if (world.clubs.some((c) => c.id === final!.runnerUpClubId)) expectedIncrease += final!.runnerUpPrize;
    expect(expectedIncrease).toBeGreaterThan(0);
    const actualIncrease = world.clubs.reduce(
      (sum, c) => sum + (c.budget ?? 0) - (before.get(c.id) ?? 0),
      0,
    );
    expect(actualIncrease).toBeCloseTo(expectedIncrease, 5);
  });

  it('stores the continental winner in history and the manager trophy case', async () => {
    const world: LeagueWorld = generateLeagueWorld(123);
    const managed: Club = world.clubs.find((c) => c.division === 2)!;
    const league = getLeagueForClub(world, managed.id);
    const deferred = league.schedule.fixtures
      .filter((f) => f.homeClubId === managed.id || f.awayClubId === managed.id)
      .sort((a, b) => b.round - a.round)[0]!;
    for (const comp of getLeagueCompetitions(world)) {
      for (const f of comp.schedule.fixtures) {
        if (f.id === deferred.id) continue;
        f.played = true;
        f.result = { homeGoals: 1, awayGoals: 0, wentToOvertime: false, seed: 1 };
      }
    }
    const cont = getContinentalCupCompetition(world)!;
    let simIndex = 0;
    progressContinentalCup(cont, 1, 18, 18, (f) => {
      const home = findClubById(world, f.homeClubId)!;
      const away = findClubById(world, f.awayClubId)!;
      const res = simulateMatch(home, away, { seed: 900 + simIndex++, allowDraw: false });
      f.played = true;
      f.result = {
        homeGoals: res.homeGoals,
        awayGoals: res.awayGoals,
        wentToOvertime: res.wentToOvertime,
        seed: res.seed,
      };
    });
    expect(cont.cup.rounds).toHaveLength(4);
    // Make the managed club win the continental final against an international guest.
    const finalRound = cont.cup.rounds[cont.cup.rounds.length - 1]!;
    const final = finalRound.fixtures[0]!;
    const guest = world.internationalClubs![0]!;
    final.homeClubId = managed.id;
    final.awayClubId = guest.id;
    final.played = true;
    final.result = { homeGoals: 2, awayGoals: 1, wentToOvertime: false, seed: 77 };
    cont.cup.winnerClubId = managed.id;
    cont.cup.winnerPrizePaid = true;
    cont.cup.paidRounds = [1, 2, 3];

    const homeClub = world.clubs.find((c) => c.id === deferred.homeClubId)!;
    const awayClub = world.clubs.find((c) => c.id === deferred.awayClubId)!;
    let result = simulateMatch(homeClub, awayClub, { seed: 1, allowDraw: true });
    for (let seed = 1; seed < 80; seed++) {
      const res = simulateMatch(homeClub, awayClub, { seed, allowDraw: true });
      const ownGoals = deferred.homeClubId === managed.id ? res.homeGoals : res.awayGoals;
      if (ownGoals > 0) {
        result = res;
        break;
      }
    }
    deferred.played = true;
    deferred.result = {
      homeGoals: result.homeGoals,
      awayGoals: result.awayGoals,
      wentToOvertime: result.wentToOvertime,
      seed: result.seed,
    };

    const save = makeSave({
      world,
      managedClubId: managed.id,
      managerCareer: createManagerCareer(managed.tier),
      boardTargetPosition: 5,
      boardCupTargetRound: 2,
    });
    useGameStore.setState({ activeSave: save, statusMessage: null });
    await useGameStore.getState().recordCompletedMatch(deferred.id, result);
    const after = useGameStore.getState().activeSave!;
    const entry = (after.seasonHistory ?? []).find((h) => h.seasonNumber === world.seasonNumber);
    expect(entry).toBeDefined();
    expect(entry!.continentalCupWinnerClubId).toBe(managed.id);
    expect(entry!.continentalCupRunnerUpClubId).toBe(guest.id);
    expect(after.managerCareer!.continentalWins).toBe(1);
    expect(
      after.managerCareer!.reputation,
    ).toBeGreaterThan(createManagerCareer(managed.tier).reputation);

    expect(buildClubSeasonRecords(after.seasonHistory!, managed.id, managed.id).some((r) => r.continentalCupWinner)).toBe(
      true,
    );
    expect(
      buildManagerTrophyCase(after.seasonHistory!, managed.id).some(
        (t) => t.type === 'continental' && t.clubId === managed.id,
      ),
    ).toBe(true);
  }, 30_000);
});
