import { describe, expect, it } from 'vitest';
import {
  advancePlayoffsToFinal,
  computeStandings,
  generateDoubleRoundRobin,
  generateLeagueWorld,
  generatePlayoffBracket,
  getLeagueSchedule,
  simulateMatch,
} from '../engine';

describe('Season Scheduler, Standings & Playoffs', () => {
  it('builds a balanced 10-club double round-robin (18 rounds, 90 matches)', () => {
    const ids = Array.from({ length: 10 }, (_, i) => `c${i + 1}`);
    const schedule = generateDoubleRoundRobin(ids, 1);

    expect(schedule.totalRegularRounds).toBe(18);
    expect(schedule.fixtures).toHaveLength(90);

    // Every club plays 9 home and 9 away matches, once per round.
    const homeCount = new Map<string, number>();
    const awayCount = new Map<string, number>();
    const pairs = new Set<string>();

    for (let r = 1; r <= 18; r++) {
      const roundFixtures = schedule.fixtures.filter((f) => f.round === r);
      expect(roundFixtures).toHaveLength(5);
      const seenInRound = new Set<string>();
      for (const f of roundFixtures) {
        expect(f.homeClubId).not.toBe(f.awayClubId);
        expect(seenInRound.has(f.homeClubId)).toBe(false);
        expect(seenInRound.has(f.awayClubId)).toBe(false);
        seenInRound.add(f.homeClubId);
        seenInRound.add(f.awayClubId);

        const pairKey = `${f.homeClubId}->${f.awayClubId}`;
        expect(pairs.has(pairKey)).toBe(false);
        pairs.add(pairKey);

        homeCount.set(f.homeClubId, (homeCount.get(f.homeClubId) ?? 0) + 1);
        awayCount.set(f.awayClubId, (awayCount.get(f.awayClubId) ?? 0) + 1);
      }
    }

    for (const id of ids) {
      expect(homeCount.get(id)).toBe(9);
      expect(awayCount.get(id)).toBe(9);
    }
  });

  it('simulates a full 18-round season plus Top-4 playoffs cleanly', () => {
    const world = generateLeagueWorld(31415);
    const clubMap = new Map(world.clubs.map((c) => [c.id, c]));

    getLeagueSchedule(world).fixtures.forEach((f, idx) => {
      const home = clubMap.get(f.homeClubId)!;
      const away = clubMap.get(f.awayClubId)!;
      const res = simulateMatch(home, away, { seed: 40000 + idx });
      f.played = true;
      f.result = {
        homeGoals: res.homeGoals,
        awayGoals: res.awayGoals,
        wentToOvertime: res.wentToOvertime,
        seed: res.seed,
      };
    });

    // Standings of the top division (10 clubs).
    const standings = computeStandings(
      world.clubs.filter((c) => c.division === 1).map((c) => c.id),
      getLeagueSchedule(world).fixtures,
    );

    expect(standings).toHaveLength(10);
    for (const row of standings) {
      expect(row.played).toBe(18);
      expect(row.won + row.drawn + row.lost).toBe(18);
      expect(row.points).toBe(row.won * 2 + row.drawn);
      expect(row.goalDifference).toBe(row.goalsFor - row.goalsAgainst);
      expect(row.form).toHaveLength(5);
    }

    // Total league points = 90 matches * 2 pts/match = 180.
    const totalPts = standings.reduce((s, r) => s + r.points, 0);
    expect(totalPts).toBe(180);

    // Run Top-4 playoffs (no draws allowed).
    const bracket = generatePlayoffBracket(standings, 1, 19);
    for (const semi of [bracket.semi1, bracket.semi2]) {
      const res = simulateMatch(clubMap.get(semi.homeClubId)!, clubMap.get(semi.awayClubId)!, {
        seed: 70000 + semi.round,
        allowDraw: false,
      });
      semi.played = true;
      semi.result = {
        homeGoals: res.homeGoals,
        awayGoals: res.awayGoals,
        wentToOvertime: res.wentToOvertime,
        seed: res.seed,
      };
      expect(semi.result.homeGoals).not.toBe(semi.result.awayGoals);
    }

    const withFinal = advancePlayoffsToFinal(bracket, 20);
    expect(withFinal.final).toBeDefined();
    const finalRes = simulateMatch(
      clubMap.get(withFinal.final!.homeClubId)!,
      clubMap.get(withFinal.final!.awayClubId)!,
      { seed: 70099, allowDraw: false },
    );
    expect(finalRes.homeGoals).not.toBe(finalRes.awayGoals);
  });
});
