import { describe, expect, it } from 'vitest';
import {
  advanceWorldToNextSeason,
  applyPostMatchConditions,
  applyRoundEconomy,
  applySeasonPrizeMoney,
  computeStandings,
  ensureClubAvailable,
  generateLeagueWorld,
  getCupCompetition,
  getLeagueCompetitions,
  getOverallRating,
  LEAGUE_DEFAULTS,
  payCupPrize,
  payCupRoundPrizes,
  progressCup,
  SeededRng,
  simulateMatch,
  startingBudgetForTier,
  TUNING,
} from '../engine';
import type { Club, Fixture, LeagueWorld } from '../engine';
import { playPlayoffs } from './playSeason';

function fixtureSeed(worldSeed: number, f: Fixture): number {
  let hash = worldSeed ^ 0x9e3779b9;
  for (let i = 0; i < f.id.length; i++) hash = Math.imul(hash ^ f.id.charCodeAt(i), 0x85ebca6b);
  return (hash >>> 0) || 12345;
}

function averageRating(clubs: readonly Club[]): number {
  const ratings = clubs.flatMap((c) => c.roster.map(getOverallRating));
  return ratings.reduce((sum, r) => sum + r, 0) / Math.max(1, ratings.length);
}

interface SeasonFacts {
  season: number;
  divisionAvg: Record<number, number>;
  retirements: number;
  returning: number;
  youthIntake: number;
  minSquadPerGender: number;
  maxSquadPerGender: number;
}

/** Simulates ten full seasons (league, cup, playoffs, growth, retirements and rollover). */
async function runSoak(seed: number, totalSeasons = 10) {
  let world: LeagueWorld = generateLeagueWorld(seed);
  world.clubs = world.clubs.map((c) => ({ ...c, budget: startingBudgetForTier(c.tier, 'normal') }));
  const rng = new SeededRng((seed ^ 0x51f15e) >>> 0);
  const facts: SeasonFacts[] = [];
  const retiredEver = new Set<string>();

  for (let s = 1; s <= totalSeasons; s++) {
    const leagueComps = getLeagueCompetitions(world);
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
    const playRound = (results: ReturnType<typeof simulateMatch>[]) => {
      applyPostMatchConditions(world, results, rng);
      applyRoundEconomy(world, results, rng);
    };

    const totalRounds = Math.max(...leagueComps.map((c) => c.schedule.totalRegularRounds));
    for (let round = 1; round <= totalRounds; round++) {
      const fixtures = leagueComps.flatMap((comp) => comp.schedule.fixtures.filter((f) => f.round === round));
      const roundResults = fixtures.map((f) => playFixture(f, true));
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

    playPlayoffs(world, (f) => playRound([playFixture(f, false)]));

    for (const comp of leagueComps) {
      const ids = world.clubs.filter((c) => c.division === comp.division).map((c) => c.id);
      applySeasonPrizeMoney(world, computeStandings(ids, comp.schedule.fixtures), comp.division);
    }

    // Includes the club's youth and reserve squads, whose players can move up.
    const beforeIds = new Set([...world.clubs, ...(world.affiliates ?? [])].flatMap((c) => c.roster.map((p) => p.id)));
    for (const club of world.clubs) {
      for (const p of club.roster) if (p.age >= TUNING.growth.retireAge) retiredEver.add(p.id);
    }

    const previousClubs = new Set(world.clubs.map((c) => c.id));
    world = advanceWorldToNextSeason(world, new SeededRng((world.seed ^ (s * 7919)) >>> 0)).world;
    const nextSeason = world.seasonNumber;

    const divisionAvg: Record<number, number> = {};
    for (const comp of leagueComps) {
      divisionAvg[comp.division] = averageRating(world.clubs.filter((c) => c.division === comp.division));
    }
    let retirements = 0;
    let youthIntake = 0;
    let minSquadPerGender = Number.POSITIVE_INFINITY;
    let maxSquadPerGender = 0;
    for (const club of world.clubs) {
      // Retired veterans are replaced by a youth prospect of the same gender.
      const youthReplacements = club.roster.filter((p) => p.id.includes(`-youth-s${nextSeason}-`)).length;
      retirements += youthReplacements;
      youthIntake += club.roster.filter((p) => p.id.includes(`-intake-s${nextSeason}-`)).length;
      for (const gender of ['F', 'M'] as const) {
        const count = club.roster.filter((p) => p.gender === gender).length;
        minSquadPerGender = Math.min(minSquadPerGender, count);
        maxSquadPerGender = Math.max(maxSquadPerGender, count);
      }
      // No player can be older than the retirement age, and every roster keeps both genders playable.
      expect(club.roster.every((p) => p.age < TUNING.growth.retireAge)).toBe(true);
      expect(club.roster.filter((p) => p.gender === 'M' && p.injuryMatches === 0).length).toBeGreaterThanOrEqual(4);
      expect(club.roster.filter((p) => p.gender === 'F' && p.injuryMatches === 0).length).toBeGreaterThanOrEqual(4);
    }
    // New faces only come from the youth intake, retirement replacements or the free agent market.
    for (const club of world.clubs) {
      for (const p of club.roster) {
        const known =
          // A team that just joined the group has a new squad.
          !previousClubs.has(club.id) ||
          beforeIds.has(p.id) ||
          p.id.includes(`-youth-s${nextSeason}-`) ||
          p.id.includes(`-intake-s${nextSeason}-`) ||
          p.id.startsWith(`fa-s${nextSeason}-`);
        expect(known).toBe(true);
      }
    }
    const returning = world.clubs.filter((c) => previousClubs.has(c.id)).length;
    facts.push({ season: s, returning, divisionAvg, retirements, youthIntake, minSquadPerGender, maxSquadPerGender });
    // Yield to the event loop between seasons so the test runner stays responsive.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  const finalIds = world.clubs.flatMap((c) => c.roster.map((p) => p.id));
  // Every retired player left the league for good.
  for (const id of retiredEver) expect(finalIds).not.toContain(id);
  return { world, facts, finalIds, retiredEver };
}

const soakSeedEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.SOAK_SEEDS;
const SOAK_SEEDS = soakSeedEnv ? soakSeedEnv.split(',').map((s) => Number(s.trim())) : [20261220];

describe('Ten-season player quality soak', () => {
  for (const seed of SOAK_SEEDS) {
    it(
      `keeps player quality, retirements, youth intake and squad sizes stable over ten seasons (seed ${seed})`,
      async () => {
        const sim = await runSoak(seed, 10);
        const facts = sim.facts;

        // Average player rating in each division stays inside a healthy band and does not drift away.
        for (const f of facts) {
          for (const division of [1, 2]) {
            const avg = f.divisionAvg[division]!;
            expect(avg).toBeGreaterThan(45);
            expect(avg).toBeLessThan(80);
          }
          // The top division keeps stronger players on average than the second division.
          expect(f.divisionAvg[1]!).toBeGreaterThanOrEqual(f.divisionAvg[2]! - 0.5);
        }
        for (const division of [1, 2]) {
          const first = facts[0]!.divisionAvg[division]!;
          const last = facts[facts.length - 1]!.divisionAvg[division]!;
          expect(Math.abs(last - first)).toBeLessThanOrEqual(8);
        }

        // Veterans retire over a long save and are replaced by youth prospects.
        const totalRetirements = facts.reduce((sum, f) => sum + f.retirements, 0);
        expect(totalRetirements).toBeGreaterThan(0);
        expect(facts.slice(-3).some((f) => f.retirements > 0)).toBe(true);

        // Every club gets a youth intake each season.
        for (const f of facts) {
          expect(f.youthIntake).toBeGreaterThanOrEqual(f.returning);
          expect(f.youthIntake).toBeLessThanOrEqual(40);
        }

        // AI squads stay inside the 7-8 players per gender limit every season.
        for (const f of facts) {
          expect(f.minSquadPerGender).toBeGreaterThanOrEqual(LEAGUE_DEFAULTS.SQUAD_MIN_PER_GENDER);
          expect(f.maxSquadPerGender).toBeLessThanOrEqual(LEAGUE_DEFAULTS.SQUAD_MAX_PER_GENDER);
        }
        // No duplicate player IDs, and no player appears in two clubs.
        expect(new Set(sim.finalIds).size).toBe(sim.finalIds.length);
        expect(sim.world.clubs).toHaveLength(20);
      },
      240_000,
    );
  }
});
