import { describe, expect, it } from 'vitest';
import {
  advancePlayoffsToFinal,
  advanceWorldToNextSeason,
  applyPostMatchConditions,
  applyRoundEconomy,
  applySeasonPrizeMoney,
  computeStandings,
  ensureClubAvailable,
  generateLeagueWorld,
  generatePlayoffBracket,
  getCupCompetition,
  getLeagueCompetitions,
  leagueFixturePrefix,
  payCupPrize,
  payCupRoundPrizes,
  progressCup,
  SeededRng,
  simulateMatch,
  startingBudgetForTier,
  TUNING,
} from '../engine';
import type { Fixture, LeagueWorld } from '../engine';

function fixtureSeed(worldSeed: number, f: Fixture): number {
  let hash = worldSeed ^ 0x9e3779b9;
  for (let i = 0; i < f.id.length; i++) hash = Math.imul(hash ^ f.id.charCodeAt(i), 0x85ebca6b);
  return (hash >>> 0) || 12345;
}

const sumValues = (values: Map<string, number>) => [...values.values()].reduce((sum, v) => sum + v, 0);

/** Runs full seasons in both divisions (league, playoffs, prize money, rollover) and returns economy facts. */
async function runSeasons(seed: number, totalSeasons = 5) {
  let world: LeagueWorld = generateLeagueWorld(seed);
  world.clubs = world.clubs.map((c) => ({ ...c, budget: startingBudgetForTier(c.tier, 'normal') }));
  const rng = new SeededRng((seed ^ 0x51f15e) >>> 0);
  const startTotal = world.clubs.reduce((sum, c) => sum + (c.budget ?? 0), 0);

  type DivisionGrowth = { avgPct: Record<number, number>; avgAbs: Record<number, number> };
  const seasonNets: number[] = [];
  const seasonMinBudgets: number[] = [];
  // Facility upgrade costs per club over all seasons, so the five-season growth check counts them as investments too.
  const facilitySpentByClubTotal = new Map<string, number>();
  const seasonGrowth: Array<{ season: number } & DivisionGrowth> = [];
  const initialDivision = new Map(world.clubs.map((c) => [c.id, c.division]));
  const initialBudget = new Map(world.clubs.map((c) => [c.id, c.budget ?? 0]));
  let lowestBudget = Number.POSITIVE_INFINITY;
  let lowestClubBudgetAtSeasonEnd = Number.POSITIVE_INFINITY;
  let worstDivisionNet = Number.POSITIVE_INFINITY;

  // Average budget growth of clubs, grouped by the division they played in at the start of the period.
  const growthByDivision = (
    startDiv: Map<string, number>,
    startBud: Map<string, number>,
    facilitySpentByClub: Map<string, number>,
  ): DivisionGrowth => {
    const bucket: Record<number, { pct: number[]; abs: number[] }> = {
      1: { pct: [], abs: [] },
      2: { pct: [], abs: [] },
    };
    for (const c of world.clubs) {
      const d = startDiv.get(c.id) ?? 1;
      const before = startBud.get(c.id) ?? 0;
      // Facility upgrades are investments, not losses.
      const after = (c.budget ?? 0) + (facilitySpentByClub.get(c.id) ?? 0);
      bucket[d]!.abs.push(after - before);
      bucket[d]!.pct.push(((after - before) / before) * 100);
    }
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    return {
      avgPct: { 1: avg(bucket[1]!.pct), 2: avg(bucket[2]!.pct) },
      avgAbs: { 1: avg(bucket[1]!.abs), 2: avg(bucket[2]!.abs) },
    };
  };

  const trackBudgets = (seasonMin: { value: number }) => {
    for (const c of world.clubs) {
      const budget = c.budget ?? 0;
      seasonMin.value = Math.min(seasonMin.value, budget);
      lowestBudget = Math.min(lowestBudget, budget);
    }
  };

  for (let s = 1; s <= totalSeasons; s++) {
    const leagueComps = getLeagueCompetitions(world);
    const seasonStartTotal = world.clubs.reduce((sum, c) => sum + (c.budget ?? 0), 0);
    const seasonMin = { value: Number.POSITIVE_INFINITY };
    const startBudget = new Map(world.clubs.map((c) => [c.id, c.budget ?? 0]));
    const startDivision = new Map(world.clubs.map((c) => [c.id, c.division]));
    const divisionStart = new Map<number, number>();
    for (const comp of leagueComps) {
      divisionStart.set(
        comp.division,
        world.clubs
          .filter((c) => c.division === comp.division)
          .reduce((sum, c) => sum + (c.budget ?? 0), 0),
      );
    }

    const playFixture = (f: Fixture, allowDraw: boolean) => {
      const home = world.clubs.find((c) => c.id === f.homeClubId)!;
      const away = world.clubs.find((c) => c.id === f.awayClubId)!;
      ensureClubAvailable(home);
      ensureClubAvailable(away);
      const res = simulateMatch(home, away, { seed: fixtureSeed(world.seed, f), allowDraw });
      f.played = true;
      f.result = {
        homeGoals: res.homeGoals,
        awayGoals: res.awayGoals,
        wentToOvertime: res.wentToOvertime,
        seed: res.seed,
      };
      return res;
    };

    // One match round for the whole world: conditions, then match income and wages via the shared engine steps.
    const playRound = (results: ReturnType<typeof simulateMatch>[]) => {
      applyPostMatchConditions(world, results, rng);
      applyRoundEconomy(world, results, rng);
      trackBudgets(seasonMin);
    };

    const totalRounds = Math.max(...leagueComps.map((c) => c.schedule.totalRegularRounds));
    for (let round = 1; round <= totalRounds; round++) {
      const fixtures = leagueComps.flatMap((comp) => comp.schedule.fixtures.filter((f) => f.round === round));
      const roundResults = fixtures.map((f) => playFixture(f, true));
      // National Cup: play the cup fixtures due in this league round (same week as the league
      // matches, so wages are charged once) and pay the cup prize when the final is decided.
      const cupComp = getCupCompetition(world);
      if (cupComp) {
        progressCup(cupComp, world.seasonNumber, totalRounds, round, (cf) => {
          roundResults.push(playFixture(cf, false));
        });
        payCupRoundPrizes(world, cupComp);
        payCupPrize(world, cupComp);
      }
      playRound(roundResults);
    }
    // The cup final is decided by the end of the regular season, and its prize is paid once.
    const finishedCup = getCupCompetition(world);
    if (finishedCup) {
      expect(finishedCup.cup.winnerClubId).toBeDefined();
      expect(finishedCup.cup.winnerPrizePaid).toBe(true);
    }

    // Top-4 playoffs in the top division only: semi-finals in one round, final in one round.
    // Lower divisions have no playoffs: the table winner is the champion.
    const topComp = leagueComps.find((c) => c.division === 1)!;
    const topIds = world.clubs.filter((c) => c.division === topComp.division).map((c) => c.id);
    const topStandings = computeStandings(topIds, topComp.schedule.fixtures);
    const bracket = generatePlayoffBracket(
      topStandings,
      s,
      topComp.schedule.totalRegularRounds + 1,
      leagueFixturePrefix(topComp.division),
    );
    playRound([playFixture(bracket.semi1, false), playFixture(bracket.semi2, false)]);
    const finalBracket = advancePlayoffsToFinal(bracket, topComp.schedule.totalRegularRounds + 2);
    const final = finalBracket.final!;
    const finalRes = playFixture(final, false);
    finalBracket.championClubId = finalRes.homeGoals > finalRes.awayGoals ? final.homeClubId : final.awayClubId;
    topComp.schedule.playoffs = finalBracket;
    playRound([finalRes]);

    // Prize money by final league position in every division.
    for (const comp of leagueComps) {
      const ids = world.clubs.filter((c) => c.division === comp.division).map((c) => c.id);
      applySeasonPrizeMoney(world, computeStandings(ids, comp.schedule.fixtures), comp.division);
    }

    seasonMinBudgets.push(seasonMin.value);
    for (const c of world.clubs) {
      lowestClubBudgetAtSeasonEnd = Math.min(lowestClubBudgetAtSeasonEnd, c.budget ?? 0);
    }

    // Rollover adds the fixed season baseline to every club (same as startNextSeason in the store)
    // and moves clubs between divisions by promotion and relegation.
    const baselinePerClub = TUNING.economy.defaultPrize + TUNING.economy.seasonBonus;
    const divisionCounts = new Map<number, number>();
    const divisionPreRolloverNet = new Map<number, number>();
    for (const comp of leagueComps) {
      const clubs = world.clubs.filter((c) => c.division === comp.division);
      divisionCounts.set(comp.division, clubs.length);
      const divisionEnd = clubs.reduce((sum, c) => sum + (c.budget ?? 0), 0);
      divisionPreRolloverNet.set(comp.division, divisionEnd - (divisionStart.get(comp.division) ?? 0));
    }

    const investedBefore = new Map(world.clubs.map((c) => [c.id, c.venue?.invested ?? 0]));
    world = advanceWorldToNextSeason(world, new SeededRng((world.seed ^ (s * 7919)) >>> 0)).world;

    // Money spent on hall levels and venue parts is an investment, not a running deficit.
    // venue.invested counts both.
    const facilitySpentByClub = new Map<string, number>();
    for (const c of world.clubs) {
      const spent = (c.venue?.invested ?? 0) - (investedBefore.get(c.id) ?? 0);
      facilitySpentByClub.set(c.id, spent);
      facilitySpentByClubTotal.set(c.id, (facilitySpentByClubTotal.get(c.id) ?? 0) + spent);
    }
    const seasonEndTotal = world.clubs.reduce((sum, c) => sum + (c.budget ?? 0), 0);
    seasonNets.push(seasonEndTotal - seasonStartTotal + sumValues(facilitySpentByClub));
    seasonGrowth.push({ season: s, ...growthByDivision(startDivision, startBudget, facilitySpentByClub) });
    // Each division should also stay near break-even on its own (including the season baseline).
    for (const comp of leagueComps) {
      const divisionNet =
        (divisionPreRolloverNet.get(comp.division) ?? 0) +
        baselinePerClub * (divisionCounts.get(comp.division) ?? 0);
      worstDivisionNet = Math.min(worstDivisionNet, divisionNet);
    }
    // Yield to the event loop between seasons, so the test runner can handle worker
    // messages during long multi-seed runs (otherwise vitest reports an RPC timeout).
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  const endTotal = world.clubs.reduce((sum, c) => sum + (c.budget ?? 0), 0);
  const upgradedFacilities = world.clubs.filter((c) => (c.facilityLevel ?? 1) > 1).length;
  return {
    seasonNets,
    seasonMinBudgets,
    seasonGrowth,
    initialGrowth: growthByDivision(initialDivision, initialBudget, facilitySpentByClubTotal),
    worstDivisionNet,
    lowestBudget,
    lowestClubBudgetAtSeasonEnd,
    startTotal,
    endTotal,
    facilitySpentTotal: sumValues(facilitySpentByClubTotal),
    upgradedFacilities,
  };
}

// Use ECONOMY_SEEDS=1,2,3,4 to run more seeds without changing the default run time.
const seedEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.ECONOMY_SEEDS;
const ECONOMY_SEEDS = seedEnv ? seedEnv.split(',').map((s) => Number(s.trim())) : [20261220, 2468];

describe('Economy money flow', () => {
  it('moves money between income, wages and budgets without leaks', () => {
    const world = generateLeagueWorld(2468);
    const home = world.clubs[0]!;
    const away = world.clubs[1]!;
    const res = simulateMatch(home, away, { seed: 4242 });
    const idle = world.clubs[2]!;
    const homeBefore = home.budget!;
    const awayBefore = away.budget!;
    const idleBefore = idle.budget!;
    const eco = applyRoundEconomy(world, [res], new SeededRng(10));
    const bills = eco.wagesByClub;
    // Budget change = match income + gate + sponsor - wages paid, for the two clubs in the match.
    const homeIncome = home.budget! - homeBefore + bills[home.id]!;
    const homeBase =
      eco.gateByClub[home.id]! + eco.sponsorByClub[home.id]! + eco.merchByClub[home.id]! + eco.venueByClub[home.id]!;
    expect(eco.attendanceByClub[home.id]!).toBeGreaterThan(0);
    expect(eco.gateByClub[home.id]!).toBeGreaterThan(0);
    expect(homeIncome).toBeGreaterThanOrEqual(TUNING.economy.homeMatchIncomeMin + homeBase - 0.1);
    expect(homeIncome).toBeLessThanOrEqual(TUNING.economy.homeMatchIncomeMax + homeBase + 0.1);
    const awayIncome = away.budget! - awayBefore + bills[away.id]!;
    expect(awayIncome).toBeCloseTo(Math.round((TUNING.economy.awayMatchIncome + eco.sponsorByClub[away.id]! + eco.merchByClub[away.id]!) * 10) / 10, 6);
    // An idle club gets sponsor income and pays wages.
    expect(idle.budget!).toBeCloseTo(
      Math.max(
        0,
        Math.round((idleBefore + eco.sponsorByClub[idle.id]! + eco.merchByClub[idle.id]! - bills[idle.id]!) * 10) / 10,
      ),
      6,
    );
  });

  it('gives more home match income to clubs with a higher facility level', () => {
    const low = generateLeagueWorld(123);
    const high = generateLeagueWorld(123);
    high.clubs[0]!.facilityLevel = TUNING.economy.facilityMaxLevel;
    const resLow = simulateMatch(low.clubs[0]!, low.clubs[1]!, { seed: 99 });
    const resHigh = simulateMatch(high.clubs[0]!, high.clubs[1]!, { seed: 99 });
    const lowBefore = low.clubs[0]!.budget!;
    const highBefore = high.clubs[0]!.budget!;
    const lowEco = applyRoundEconomy(low, [resLow], new SeededRng(11));
    const highEco = applyRoundEconomy(high, [resHigh], new SeededRng(11));
    const lowNet = low.clubs[0]!.budget! - lowBefore + lowEco.wagesByClub[low.clubs[0]!.id]!;
    const highNet = high.clubs[0]!.budget! - highBefore + highEco.wagesByClub[high.clubs[0]!.id]!;
    expect(highNet).toBeGreaterThan(lowNet);
    // A better facility also brings more fans and more ticket income.
    expect(highEco.attendanceByClub[high.clubs[0]!.id]!).toBeGreaterThan(lowEco.attendanceByClub[low.clubs[0]!.id]!);
    expect(highEco.gateByClub[high.clubs[0]!.id]!).toBeGreaterThan(lowEco.gateByClub[low.clubs[0]!.id]!);
  });
});

describe('Economy health over five full seasons', () => {
  for (const seed of ECONOMY_SEEDS) {
    it(
      `keeps every club solvent and avoids a league-wide deficit (seed ${seed})`,
      async () => {
        const sim = await runSeasons(seed, 5);

        // No club budget ever reaches zero, after any round or at any season end.
        expect(sim.lowestBudget).toBeGreaterThan(0);
        expect(sim.lowestClubBudgetAtSeasonEnd).toBeGreaterThan(0);
        for (const min of sim.seasonMinBudgets) expect(min).toBeGreaterThan(0);

        // League-wide balance per season (match income + prize money + season baseline - wages)
        // must not be a large deficit. A tiny negative value is allowed for rounding differences.
        const allowedDeficit = -10;
        for (const net of sim.seasonNets) {
          expect(net).toBeGreaterThanOrEqual(allowedDeficit);
        }

        // Each division must stay healthy on its own too (league, cup and season baseline included).
        expect(sim.worstDivisionNet).toBeGreaterThanOrEqual(allowedDeficit);

        // The league must not slowly drain over five seasons: budgets plus facility
        // investments stay within 5% of the start.
        expect(sim.endTotal + sim.facilitySpentTotal).toBeGreaterThanOrEqual(sim.startTotal * 0.95);

        // Lower-division clubs must not grow their budgets much faster than top-division clubs.
        // From season 2 on, Division 2 growth stays close to Division 1 growth (per club, per season).
        for (const g of sim.seasonGrowth.filter((x) => x.season >= 2)) {
          expect(g.avgPct[2]!).toBeLessThanOrEqual(g.avgPct[1]! + 5);
          expect(g.avgAbs[2]!).toBeLessThanOrEqual(g.avgAbs[1]! + 8);
        }
        // Over five seasons the second division grows slowly: it stays positive and below Division 1.
        const initialD1 = sim.initialGrowth.avgPct[1]!;
        const initialD2 = sim.initialGrowth.avgPct[2]!;
        expect(initialD2).toBeGreaterThanOrEqual(0);
        expect(initialD2).toBeLessThanOrEqual(initialD1 + 3);
        // AI clubs spend spare money on their facility over time.
        expect(sim.upgradedFacilities).toBeGreaterThan(0);
      },
      150_000,
    );
  }
});
