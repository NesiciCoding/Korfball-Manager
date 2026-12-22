import { describe, expect, it } from 'vitest';
import {
  applyPostMatchConditions,
  generateLeagueWorld,
  getOverallRating,
  renewalWageDemand,
  SeededRng,
  TUNING,
} from '../engine';
import type { MatchResult, Player, PlayerMatchStats } from '../engine';

function playerStats(
  player: Player,
  team: 'home' | 'away',
  secondsPlayed: number,
  matchRating: number,
): PlayerMatchStats {
  return {
    playerId: player.id,
    team,
    gender: player.gender,
    startingVak: 'vak1',
    secondsPlayed,
    goals: 0,
    shotsAttempted: 0,
    shotsOnTarget: 0,
    freeShotsAttempted: 0,
    freeShotsScored: 0,
    penaltiesAttempted: 0,
    penaltiesScored: 0,
    freePassGoals: 0,
    assists: 0,
    passesCompleted: 0,
    passesAttempted: 0,
    offensiveRebounds: 0,
    defensiveRebounds: 0,
    turnovers: 0,
    steals: 0,
    forcedDefendedShots: 0,
    foulsCommitted: 0,
    foulsWon: 0,
    matchRating,
  };
}

function fakeResult(
  homeClubId: string,
  awayClubId: string,
  homeGoals: number,
  awayGoals: number,
  playerStatsMap: Record<string, PlayerMatchStats> = {},
): MatchResult {
  return {
    seed: 1,
    homeClubId,
    awayClubId,
    homeGoals,
    awayGoals,
    wentToOvertime: false,
    durationSeconds: 3000,
    vakSwaps: 0,
    teamStats: {} as MatchResult['teamStats'],
    playerStats: playerStatsMap,
    events: [],
    frames: [],
  };
}

function resetPlayer(player: Player, morale = 50, form = 50): void {
  player.morale = morale;
  player.form = form;
  player.fitness = 100;
  player.injuryMatches = 0;
}

/** RNG stub that never rolls an injury, so morale tests stay deterministic. */
const noInjuries = {
  chance: () => false,
  int: (min: number) => min,
  pick: <T,>(items: readonly T[]): T => items[0]!,
} as unknown as SeededRng;

describe('Player morale and playing time', () => {
  it('rises with wins and match time and drops on losses', () => {
    const world = generateLeagueWorld(2468);
    const home = world.clubs[0]!;
    const away = world.clubs[1]!;
    const playedHome = home.roster[0]!;
    const shortHome = home.roster[1]!;
    const playedAway = away.roster[0]!;
    for (const p of [playedHome, shortHome, playedAway]) resetPlayer(p);

    const result = fakeResult(home.id, away.id, 30, 10, {
      [playedHome.id]: playerStats(playedHome, 'home', 1800, 6.5),
      [shortHome.id]: playerStats(shortHome, 'home', 300, 6.5),
      [playedAway.id]: playerStats(playedAway, 'away', 1800, 6.5),
    });
    applyPostMatchConditions(world, result, noInjuries, undefined, false);

    expect(playedHome.morale).toBeGreaterThan(50);
    expect(shortHome.morale).toBeGreaterThan(50);
    // More minutes on the pitch give more morale than a short cameo.
    expect(playedHome.morale).toBeGreaterThan(shortHome.morale);
    // The losing team loses morale.
    expect(playedAway.morale).toBeLessThan(50);
    expect(home.lossStreak).toBe(0);
    expect(away.lossStreak).toBe(1);
  });

  it('adds an extra morale drop when a losing run grows', () => {
    const run = (streak: number) => {
      const world = generateLeagueWorld(2468);
      const home = world.clubs[0]!;
      const away = world.clubs[1]!;
      away.lossStreak = streak;
      const player = away.roster[0]!;
      resetPlayer(player);
      const result = fakeResult(home.id, away.id, 25, 15, {
        [player.id]: playerStats(player, 'away', 1800, 6.5),
      });
      applyPostMatchConditions(world, result, noInjuries, undefined, false);
      return { morale: player.morale, streak: away.lossStreak };
    };
    const shortRun = run(1);
    const longRun = run(TUNING.morale.lossStreakThreshold - 1);
    expect(longRun.streak).toBe(TUNING.morale.lossStreakThreshold);
    expect(longRun.morale).toBeLessThan(shortRun.morale);
  });

  it('makes good players unhappy on the bench', () => {
    const world = generateLeagueWorld(777);
    const home = world.clubs[0]!;
    const away = world.clubs[1]!;
    const good = world.clubs
      .flatMap((c) => c.roster)
      .find((p) => getOverallRating(p) >= TUNING.morale.benchGoodRating)!;
    expect(good).toBeDefined();
    resetPlayer(good);
    // No player stats: every player sits on the bench this round.
    const result = fakeResult(home.id, away.id, 20, 20, {});
    applyPostMatchConditions(world, result, noInjuries, undefined, true);
    expect(good.morale).toBe(50 - TUNING.morale.benchGoodDrop);
  });

  it('lowers form when morale is low and raises the renewal wage demand', () => {
    const world = generateLeagueWorld(123);
    const home = world.clubs[0]!;
    const away = world.clubs[1]!;
    const unhappy = home.roster[0]!;
    const happy = home.roster[1]!;
    resetPlayer(unhappy, 25);
    resetPlayer(happy, 70);
    const result = fakeResult(home.id, away.id, 24, 18, {
      [unhappy.id]: playerStats(unhappy, 'home', 1800, 6.5),
      [happy.id]: playerStats(happy, 'home', 1800, 6.5),
    });
    applyPostMatchConditions(world, result, noInjuries, undefined, false);
    expect(unhappy.morale).toBeLessThan(TUNING.morale.lowThreshold);
    expect(unhappy.form).toBeLessThan(happy.form);

    const calm: Player = { ...structuredClone(home.roster[2]!), form: 50, morale: 70 };
    const grumpy: Player = { ...calm, morale: 20 };
    const calmDemand = renewalWageDemand(calm, 1);
    const grumpyDemand = renewalWageDemand(grumpy, 1);
    expect(grumpyDemand).toBeGreaterThan(calmDemand);
    expect(grumpyDemand).toBeCloseTo(calmDemand * TUNING.morale.lowWageMultiplier, 1);
  });
});
