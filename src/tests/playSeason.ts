import {
  advancePlayoffs,
  getLeagueCompetitions,
  seasonDecided,
  simulateMatch,
} from '../engine';
import type { Fixture, LeagueWorld, MatchResult } from '../engine';

/** Simulates one fixture and stores its result on it. */
export function playFixture(world: LeagueWorld, f: Fixture, seed: number, allowDraw: boolean): MatchResult {
  const home = world.clubs.find((c) => c.id === f.homeClubId)!;
  const away = world.clubs.find((c) => c.id === f.awayClubId)!;
  const res = simulateMatch(home, away, { seed, allowDraw });
  f.played = true;
  f.result = {
    homeGoals: res.homeGoals,
    awayGoals: res.awayGoals,
    wentToOvertime: res.wentToOvertime,
    seed: res.seed,
  };
  return res;
}

/** Plays every play-off match of a finished regular season. */
export function playPlayoffs(world: LeagueWorld, play: (f: Fixture) => void): void {
  for (let progressed = true; progressed; ) {
    progressed = false;
    for (const tie of advancePlayoffs(world)?.ties ?? []) {
      for (const f of tie.fixtures) {
        if (f.played) continue;
        play(f);
        progressed = true;
      }
    }
  }
}

/** Plays the whole league season and its play-offs. */
export function playSeason(world: LeagueWorld, seed = world.seed): void {
  let n = 0;
  for (const comp of getLeagueCompetitions(world)) {
    for (const f of comp.schedule.fixtures) playFixture(world, f, seed + n++, true);
  }
  playPlayoffs(world, (f) => playFixture(world, f, seed + n++, false));
  if (!seasonDecided(world)) throw new Error('season not decided');
}
