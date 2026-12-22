import { describe, expect, it } from 'vitest';
import {
  advanceCup,
  advanceWorldToNextSeason,
  applyPostMatchConditions,
  applyRoundEconomy,
  cupWinner,
  findFixture,
  generateLeagueWorld,
  getCupCompetition,
  getLeagueSchedule,
  generatePlayoffBracket,
  listAllFixtures,
  payCupPrize,
  payCupRoundPrizes,
  progressCup,
  computeStandings,
  SeededRng,
  simulateMatch,
  TUNING,
} from '../engine';
import type { ConditionReport, CupCompetition, Fixture, LeagueWorld } from '../engine';

function playCupFixture(world: LeagueWorld, f: Fixture, idx: number) {
  const home = world.clubs.find((c) => c.id === f.homeClubId)!;
  const away = world.clubs.find((c) => c.id === f.awayClubId)!;
  const res = simulateMatch(home, away, { seed: 5000 + idx, allowDraw: false });
  f.played = true;
  f.result = {
    homeGoals: res.homeGoals,
    awayGoals: res.awayGoals,
    wentToOvertime: res.wentToOvertime,
    seed: res.seed,
  };
}

describe('National Cup', () => {
  it('creates a cup competition in the world next to the league', () => {
    const world = generateLeagueWorld(20261220);
    expect(world.competitions).toHaveLength(4);
    expect(world.competitions.filter((c) => c.kind === 'league')).toHaveLength(2);
    expect(world.competitions.some((c) => c.kind === 'continental_cup')).toBe(true);
    const cup = getCupCompetition(world);
    expect(cup).toBeDefined();
    expect(cup!.id).toBe('national-cup');
    expect(cup!.cup.totalRounds).toBe(5);
    // 20 clubs: 8 play a first round, 12 get a bye.
    expect(cup!.cup.rounds).toHaveLength(1);
    expect(cup!.cup.rounds[0]!.fixtures).toHaveLength(4);
    expect(cup!.cup.rounds[0]!.name).toBe('Play-in');
    expect(cup!.cup.byes).toHaveLength(12);
    const drawn = new Set<string>([
      ...cup!.cup.rounds[0]!.fixtures.flatMap((f) => [f.homeClubId, f.awayClubId]),
      ...cup!.cup.byes,
    ]);
    expect(drawn.size).toBe(20);
    // Cup rounds are played inside league rounds.
    for (const round of cup!.cup.rounds) {
      expect(round.leagueRound).toBeGreaterThanOrEqual(1);
      expect(round.leagueRound).toBeLessThanOrEqual(getLeagueSchedule(world).totalRegularRounds);
    }
  });

  it('plays a full cup to a winner and leaves the league schedule unchanged', () => {
    const world = generateLeagueWorld(2468);
    const leagueBefore = getLeagueSchedule(world).fixtures.map((f) => `${f.id}:${f.homeClubId}:${f.awayClubId}`);
    const cup = getCupCompetition(world)!;
    let idx = 0;
    const play = (f: Fixture) => playCupFixture(world, f, idx++);

    // No league round yet: nothing is due.
    progressCup(cup, 1, 18, 1, play);
    expect(cup.cup.rounds).toHaveLength(1);

    // Playing up to the last league round completes every cup round.
    progressCup(cup, 1, 18, 18, play);

    const fixtures = cup.cup.rounds.flatMap((r) => r.fixtures);
    expect(cup.cup.rounds).toHaveLength(5);
    expect(fixtures).toHaveLength(19);
    expect(fixtures.every((f) => f.played && f.result)).toBe(true);
    expect(fixtures.every((f) => f.result!.homeGoals !== f.result!.awayGoals)).toBe(true);
    expect(fixtures.every((f) => f.stage === 'cup')).toBe(true);
    expect(cup.cup.winnerClubId).toBeDefined();
    expect(cup.cup.byes).toHaveLength(0);

    // Every club starts in the cup exactly once.
    const firstRoundClubs = new Set([
      ...cup.cup.rounds[0]!.fixtures.flatMap((f) => [f.homeClubId, f.awayClubId]),
    ]);
    expect(firstRoundClubs.size + 12).toBe(20);

    // The winner of every fixture appears in the next round.
    for (let i = 0; i < cup.cup.rounds.length - 1; i++) {
      const winners = cup.cup.rounds[i]!.fixtures.map((f) => cupWinner(f)!);
      const nextClubs = new Set(
        cup.cup.rounds[i + 1]!.fixtures.flatMap((f) => [f.homeClubId, f.awayClubId]),
      );
      for (const w of winners) expect(nextClubs.has(w)).toBe(true);
    }

    // The league fixtures are untouched by the cup.
    expect(getLeagueSchedule(world).fixtures.map((f) => `${f.id}:${f.homeClubId}:${f.awayClubId}`)).toEqual(
      leagueBefore,
    );
    expect(getLeagueSchedule(world).fixtures.every((f) => !f.played)).toBe(true);
  });

  it('keeps the managed club cup fixtures unplayed until the manager plays them', () => {
    const world = generateLeagueWorld(777);
    const cup = getCupCompetition(world)!;
    const managedId = 'club-1';
    const playInFixture = cup.cup.rounds[0]!.fixtures.find(
      (f) => f.homeClubId === managedId || f.awayClubId === managedId,
    );
    // Use a club from the first round when club-1 is not in it.
    const firstFixture = playInFixture ?? cup.cup.rounds[0]!.fixtures[0]!;
    const myClub = managedId === firstFixture.homeClubId || managedId === firstFixture.awayClubId
      ? managedId
      : firstFixture.homeClubId;

    let idx = 0;
    progressCup(cup, 1, 18, 18, (f) => playCupFixture(world, f, idx++), myClub);

    // The club's own fixture stays open, so the first round is not complete and no new round is drawn.
    expect(firstFixture.played).toBe(false);
    expect(cup.cup.rounds).toHaveLength(1);
    expect(cup.cup.rounds[0]!.fixtures.filter((f) => f.played)).toHaveLength(3);

    // The manager's fixture can be found and played like any league fixture.
    expect(findFixture(world, firstFixture.id)).toBe(firstFixture);
    playCupFixture(world, firstFixture, idx++);
    expect(advanceCup(cup, 1, 18)).toBe(true);
    expect(cup.cup.rounds).toHaveLength(2);
    // The club is in the next round because it won its first match.
    const nextRound = cup.cup.rounds[1]!;
    expect(
      nextRound.fixtures.some((f) => f.homeClubId === myClub || f.awayClubId === myClub),
    ).toBe(cupWinner(firstFixture) === myClub);
  });

  it('gives every new season a fresh cup and keeps it in the competitions list', () => {
    const world = generateLeagueWorld(31);
    const oldCup = getCupCompetition(world) as CupCompetition;
    const { world: next } = advanceWorldToNextSeason(world, new SeededRng(99));
    expect(next.competitions.filter((c) => c.kind === 'league')).toHaveLength(2);
    const newCup = getCupCompetition(next)!;
    expect(newCup).toBeDefined();
    expect(newCup.seasonNumber).toBe(2);
    expect(newCup.cup.rounds).toHaveLength(1);
    expect(newCup.cup.rounds[0]!.fixtures).toHaveLength(4);
    expect(newCup.cup.rounds[0]!.fixtures).not.toBe(oldCup.cup.rounds[0]!.fixtures);
    const cupFixtures = listAllFixtures(next).filter((f) => f.stage === 'cup');
    expect(cupFixtures).toHaveLength(4);
    expect(cupFixtures.every((f) => f.id.startsWith('s2-cup-'))).toBe(true);
  });

  it('charges wages once per round when a club plays a cup match and a league match in the same round', () => {
    const world = generateLeagueWorld(123);
    const home = world.clubs[0]!;
    const away = world.clubs[1]!;
    const res = simulateMatch(home, away, { seed: 4242, allowDraw: false });
    const budgetOf = (id: string) => world.clubs.find((c) => c.id === id)!.budget ?? 0;

    // First match of the round (cup): gate income and one round of wages.
    const first = applyRoundEconomy(world, [res], new SeededRng(10));
    expect(first.wagesByClub[home.id]).toBeGreaterThan(0);
    expect(first.wagesByClub[away.id]).toBeGreaterThan(0);

    // Second match of the round (league): gate income only, no second wage charge.
    const mid = budgetOf(home.id);
    const second = applyRoundEconomy(world, [res], new SeededRng(10), { chargeWages: false });
    expect(second.wagesByClub[home.id]).toBe(0);
    expect(second.wagesByClub[away.id]).toBe(0);
    expect(second.incomeByClub[home.id]!).toBeGreaterThanOrEqual(TUNING.economy.homeMatchIncomeMin);
    expect(budgetOf(home.id)).toBeGreaterThanOrEqual(mid + second.gateByClub[home.id]!);
  });

  it('skips weekly recovery and training on a second match in the same round', () => {
    const world = generateLeagueWorld(123);
    const idle = world.clubs[0]!;
    const home = world.clubs[1]!;
    const away = world.clubs[2]!;
    for (const p of idle.roster) {
      p.fitness = 50;
      p.injuryMatches = 0;
    }
    const injured = idle.roster[0]!;
    injured.injuryMatches = 2;
    const res = simulateMatch(home, away, { seed: 4242, allowDraw: false });

    // Second match of the round: no rest recovery, injury countdown or weekly training for idle players.
    const report: ConditionReport = { injuries: [], trainingGains: [] };
    applyPostMatchConditions(world, res, new SeededRng(11), report, false);
    expect(idle.roster.every((p) => p.fitness === 50)).toBe(true);
    expect(injured.injuryMatches).toBe(2);
    expect(report.trainingGains.filter((g) => g.clubId === idle.id)).toHaveLength(0);

    // A full round step recovers players once, ticks injuries down and runs training.
    applyPostMatchConditions(world, res, new SeededRng(11), report, true);
    const expectedFitness = Math.min(100, 50 + TUNING.injuries.restRecovery);
    for (const p of idle.roster.slice(1)) expect(p.fitness).toBe(expectedFitness);
    expect(injured.fitness).toBe(Math.min(100, expectedFitness + 4));
    expect(injured.injuryMatches).toBe(1);
  });

  it('pays cup prize money once when the final is decided', () => {
    const world = generateLeagueWorld(2468);
    const cup = getCupCompetition(world)!;
    let idx = 0;
    const play = (f: Fixture) => playCupFixture(world, f, idx++);
    const round = (v: number) => Math.round(v * 10) / 10;
    const budgetOf = (id: string) => world.clubs.find((c) => c.id === id)!.budget!;

    // Semi-finals done, final still to play: no prize yet.
    progressCup(cup, 1, 18, 13, play);
    expect(cup.cup.rounds).toHaveLength(5);
    expect(cup.cup.winnerClubId).toBeUndefined();
    expect(payCupPrize(world, cup)).toBeNull();

    // Final played: winner and runner-up get their prize.
    progressCup(cup, 1, 18, 16, play);
    const winnerId = cup.cup.winnerClubId!;
    const final = cup.cup.rounds[cup.cup.rounds.length - 1]!.fixtures[0]!;
    const runnerUpId = final.homeClubId === winnerId ? final.awayClubId : final.homeClubId;
    const other = world.clubs.find((c) => c.id !== winnerId && c.id !== runnerUpId)!;
    const winnerBefore = budgetOf(winnerId);
    const runnerUpBefore = budgetOf(runnerUpId);
    const otherBefore = other.budget!;

    expect(TUNING.economy.cupWinnerPrize).toBeGreaterThan(TUNING.economy.cupRunnerUpPrize);
    expect(TUNING.economy.cupRunnerUpPrize).toBeGreaterThan(0);

    const payment = payCupPrize(world, cup);
    expect(payment).toEqual({
      winnerClubId: winnerId,
      runnerUpClubId: runnerUpId,
      winnerPrize: TUNING.economy.cupWinnerPrize,
      runnerUpPrize: TUNING.economy.cupRunnerUpPrize,
    });
    expect(budgetOf(winnerId)).toBe(round(winnerBefore + TUNING.economy.cupWinnerPrize));
    expect(budgetOf(runnerUpId)).toBe(round(runnerUpBefore + TUNING.economy.cupRunnerUpPrize));
    expect(budgetOf(other.id)).toBe(otherBefore);

    // Paid only once.
    const winnerAfter = budgetOf(winnerId);
    expect(payCupPrize(world, cup)).toBeNull();
    expect(budgetOf(winnerId)).toBe(winnerAfter);
  });

  it('pays a prize for each cup round won, once per round', () => {
    const world = generateLeagueWorld(2468);
    const cup = getCupCompetition(world)!;
    const round = (v: number) => Math.round(v * 10) / 10;
    const budgetOf = (id: string) => world.clubs.find((c) => c.id === id)!.budget!;
    let idx = 0;
    const play = (f: Fixture) => playCupFixture(world, f, idx++);

    // Round 1 complete: every winner of round 1 gets the round 1 prize once.
    progressCup(cup, 1, 18, 3, play);
    const round1Winners = cup.cup.rounds[0]!.fixtures.map((f) => cupWinner(f)!);
    const before = new Map(round1Winners.map((id) => [id, budgetOf(id)]));
    const firstPayments = payCupRoundPrizes(world, cup);
    expect(firstPayments).toHaveLength(round1Winners.length);
    expect(firstPayments.every((p) => p.amount === TUNING.economy.cupRoundPrizes[0])).toBe(true);
    for (const id of round1Winners) {
      expect(budgetOf(id)).toBe(round(before.get(id)! + TUNING.economy.cupRoundPrizes[0]!));
    }
    // A second call pays nothing.
    expect(payCupRoundPrizes(world, cup)).toHaveLength(0);
  });

  it('creates a Super Cup between the league champion and the cup winner in the next season', () => {
    const world = generateLeagueWorld(2468);
    const cup = getCupCompetition(world)!;
    let idx = 0;
    progressCup(cup, 1, 18, 18, (f) => playCupFixture(world, f, idx++));

    const top = getLeagueSchedule(world);
    const clubMap = new Map(world.clubs.map((c) => [c.id, c]));
    const topIds = world.clubs.filter((c) => c.division === 1).map((c) => c.id);
    top.fixtures.forEach((f, i) => {
      const home = clubMap.get(f.homeClubId)!;
      const away = clubMap.get(f.awayClubId)!;
      const res = simulateMatch(home, away, { seed: 7000 + i, allowDraw: true });
      f.played = true;
      f.result = { homeGoals: res.homeGoals, awayGoals: res.awayGoals, wentToOvertime: res.wentToOvertime, seed: res.seed };
    });
    const standings = computeStandings(topIds, top.fixtures);
    const cupWinnerId = cup.cup.winnerClubId!;
    const championId = standings.find((row) => row.clubId !== cupWinnerId)!.clubId;
    top.playoffs = {
      ...generatePlayoffBracket(standings, 1, top.totalRegularRounds + 1),
      championClubId: championId,
    };

    const { world: next } = advanceWorldToNextSeason(world, new SeededRng(99));
    const superCup = next.competitions.find((c) => c.kind === 'supercup');
    expect(superCup?.kind).toBe('supercup');
    if (superCup?.kind === 'supercup') {
      expect(superCup.fixture.homeClubId).toBe(championId);
      expect(superCup.fixture.awayClubId).toBe(cupWinnerId);
      expect(superCup.fixture.round).toBe(0);
      expect(superCup.fixture.stage).toBe('supercup');
    }
  });
});
