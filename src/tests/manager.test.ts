import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyManagerMatch,
  applyManagerSeason,
  createManagerCareer,
  generateJobOffers,
  generateLeagueWorld,
  getLeagueForClub,
  managerWinRate,
  simulateMatch,
  TUNING,
} from '../engine';
import { SAVE_VERSION } from '../state/persistence';
import type { SaveGameData } from '../state/persistence';
import { useGameStore } from '../state/gameStore';

function makeSave(save: Partial<SaveGameData> & Pick<SaveGameData, 'world' | 'managedClubId'>): SaveGameData {
  return {
    id: 'save-manager-test',
    name: 'Manager Test',
    managerName: 'Coach',
    currentRound: 1,
    updatedAt: new Date().toISOString(),
    version: SAVE_VERSION,
    seasonPlayerStats: {},
    matchSummaries: {},
    seasonHistory: [],
    transferMarket: [],
    ...save,
  } as SaveGameData;
}

describe('Manager reputation, job offers and career record', () => {
  beforeEach(() => {
    useGameStore.setState({ activeSave: null, statusMessage: null, liveFixtureId: null });
  });

  it('starts reputation by club tier and changes it with match results', () => {
    const low = createManagerCareer(1);
    const high = createManagerCareer(5);
    expect(high.reputation).toBeGreaterThan(low.reputation);
    expect(low.reputation).toBe(TUNING.manager.startReputationBase + TUNING.manager.startReputationPerTier);

    const afterWin = applyManagerMatch(low, 'win');
    expect(afterWin.matches).toBe(1);
    expect(afterWin.wins).toBe(1);
    expect(afterWin.reputation).toBeGreaterThan(low.reputation);
    expect(managerWinRate(afterWin)).toBe(1);

    const afterDraw = applyManagerMatch(afterWin, 'draw');
    expect(afterDraw.draws).toBe(1);
    const afterLoss = applyManagerMatch(afterDraw, 'loss');
    expect(afterLoss.losses).toBe(1);
    expect(afterLoss.reputation).toBeLessThan(afterDraw.reputation);
    expect(managerWinRate(afterLoss)).toBeCloseTo(1 / 3, 5);

    // Reputation never drops below 0 or rises above 100.
    let rockBottom = low;
    for (let i = 0; i < 500; i++) rockBottom = applyManagerMatch(rockBottom, 'loss');
    expect(rockBottom.reputation).toBe(0);
    let superstar = high;
    for (let i = 0; i < 1000; i++) superstar = applyManagerMatch(superstar, 'win');
    expect(superstar.reputation).toBe(100);
  });

  it('grows reputation and record with targets, titles, cups and promotion', () => {
    const start = createManagerCareer(2);
    const season = applyManagerSeason(start, {
      leagueTargetMet: true,
      cupTargetMet: true,
      leagueTitle: true,
      cupWin: true,
      superCupWin: true,
      promoted: true,
    });
    expect(season.seasons).toBe(1);
    expect(season.leagueTitles).toBe(1);
    expect(season.cupWins).toBe(1);
    expect(season.superCupWins).toBe(1);
    expect(season.promotions).toBe(1);
    const expectedGain =
      TUNING.manager.reputationLeagueTargetMet +
      TUNING.manager.reputationCupTargetMet +
      TUNING.manager.reputationLeagueTitle +
      TUNING.manager.reputationCupWin +
      TUNING.manager.reputationSuperCupWin +
      TUNING.manager.reputationPromotion;
    expect(season.reputation).toBeCloseTo(Math.min(100, start.reputation + expectedGain), 1);

    // A missed target season adds no reputation and no trophies.
    const missed = applyManagerSeason(start, { leagueTargetMet: false, cupTargetMet: false });
    expect(missed.seasons).toBe(1);
    expect(missed.reputation).toBe(start.reputation);
    expect(missed.leagueTitles).toBe(0);
  });

  it('offers jobs only from bigger clubs when reputation is high enough', () => {
    const world = generateLeagueWorld(123);
    // A second-division underdog (lowest tier in the division).
    const current = world.clubs.filter((c) => c.division === 2).sort((a, b) => a.tier - b.tier)[0]!;
    const lowRep = { ...createManagerCareer(current.tier), reputation: 0 };
    expect(generateJobOffers(lowRep, world, current.id)).toHaveLength(0);

    const highRep = { ...createManagerCareer(current.tier), reputation: 100 };
    const offers = generateJobOffers(highRep, world, current.id);
    expect(offers.length).toBeGreaterThan(0);
    expect(offers.length).toBeLessThanOrEqual(TUNING.manager.maxJobOffers);
    for (const offer of offers) {
      const club = world.clubs.find((c) => c.id === offer.clubId)!;
      expect(offer.clubId).not.toBe(current.id);
      expect(club.tier).toBeGreaterThan(current.tier);
      expect(club.division).toBeLessThanOrEqual(current.division);
      expect(offer.seasonNumber).toBe(world.seasonNumber);
    }
    // Offers are sorted with the biggest club first.
    expect(offers[0]!.tier).toBeGreaterThanOrEqual(offers[offers.length - 1]!.tier);
  });

  it('accepts and dismisses job offers in the game store', async () => {
    const world = generateLeagueWorld(456);
    const current = world.clubs.filter((c) => c.division === 2).sort((a, b) => a.tier - b.tier)[0]!;
    const career = { ...createManagerCareer(current.tier), reputation: 100 };
    const offers = generateJobOffers(career, world, current.id);
    expect(offers.length).toBeGreaterThan(0);
    const offer = offers[0]!;
    const save = makeSave({
      world,
      managedClubId: current.id,
      managerCareer: career,
      jobOffers: offers,
      boardTargetPosition: 9,
    });
    useGameStore.setState({ activeSave: save, statusMessage: null });

    await useGameStore.getState().dismissJobOffers();
    expect(useGameStore.getState().activeSave!.jobOffers).toEqual([]);
    expect(useGameStore.getState().activeSave!.managedClubId).toBe(current.id);
    expect(useGameStore.getState().statusMessage).toMatch(/stay with/i);
    // A dismissed offer cannot be accepted any more.
    const rejected = await useGameStore.getState().acceptJobOffer(offer.clubId);
    expect(rejected.ok).toBe(false);

    useGameStore.setState({ activeSave: { ...save, jobOffers: offers }, statusMessage: null });
    const accepted = await useGameStore.getState().acceptJobOffer(offer.clubId);
    expect(accepted.ok).toBe(true);
    const after = useGameStore.getState().activeSave!;
    expect(after.managedClubId).toBe(offer.clubId);
    expect(after.jobOffers).toEqual([]);
    expect(after.sacked).toBe(false);
    expect(after.boardConfidence).toBe(TUNING.economy.confidenceAfterNewJob);
    const newClub = world.clubs.find((c) => c.id === offer.clubId)!;
    expect(after.boardCupTargetRound).toBeGreaterThan(0);
    expect(after.boardTargetPosition).toBeGreaterThan(0);
    expect(newClub.division).toBeLessThanOrEqual(current.division);
  });

  it('counts matches and reputation when a managed fixture is recorded', async () => {
    const world = generateLeagueWorld(789);
    const club = world.clubs[0]!;
    const league = getLeagueForClub(world, club.id);
    const fixture = league.schedule.fixtures.find(
      (f) => f.round === 1 && (f.homeClubId === club.id || f.awayClubId === club.id),
    )!;
    expect(fixture).toBeDefined();
    const home = world.clubs.find((c) => c.id === fixture.homeClubId)!;
    const away = world.clubs.find((c) => c.id === fixture.awayClubId)!;
    const result = simulateMatch(home, away, { seed: 42, allowDraw: true });
    const save = makeSave({
      world,
      managedClubId: club.id,
      managerCareer: createManagerCareer(club.tier),
    });
    useGameStore.setState({ activeSave: save, statusMessage: null });

    await useGameStore.getState().recordCompletedMatch(fixture.id, result);
    const after = useGameStore.getState().activeSave!;
    const record = after.managerCareer!;
    expect(record.matches).toBe(1);
    expect(record.wins + record.draws + record.losses).toBe(1);
    const managedGoals = result.homeClubId === club.id ? result.homeGoals : result.awayGoals;
    const opponentGoals = result.homeClubId === club.id ? result.awayGoals : result.homeGoals;
    if (managedGoals > opponentGoals) expect(record.wins).toBe(1);
    else if (managedGoals === opponentGoals) expect(record.draws).toBe(1);
    else expect(record.losses).toBe(1);
    expect(record.reputation).not.toBe(createManagerCareer(club.tier).reputation);
  }, 30_000);
});
