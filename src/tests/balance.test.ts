import { describe, expect, it } from 'vitest';
import { generateLeagueWorld, simulateMatch } from '../engine';

describe('Korfball Match Simulation Balance (Monte Carlo)', () => {
  const world = generateLeagueWorld(2026);

  it('produces realistic indoor korfball scores and stat distributions over 100 matches', () => {
    const matches = 100;
    let totalGoalsHome = 0;
    let totalGoalsAway = 0;
    let totalShots = 0;
    let totalGoals = 0;
    let totalOffReb = 0;
    let totalDefReb = 0;
    let totalPenalties = 0;
    let totalFreePasses = 0;
    let totalDefendedViolations = 0;

    for (let i = 0; i < matches; i++) {
      const home = world.clubs[i % world.clubs.length]!;
      const away = world.clubs[(i * 3 + 1) % world.clubs.length]!;
      if (home.id === away.id) continue;
      const res = simulateMatch(home, away, { seed: 5000 + i });

      totalGoalsHome += res.homeGoals;
      totalGoalsAway += res.awayGoals;
      totalGoals += res.homeGoals + res.awayGoals;
      totalShots += res.teamStats.home.shotsAttempted + res.teamStats.away.shotsAttempted;
      totalOffReb += res.teamStats.home.offensiveRebounds + res.teamStats.away.offensiveRebounds;
      totalDefReb += res.teamStats.home.defensiveRebounds + res.teamStats.away.defensiveRebounds;
      totalPenalties += res.teamStats.home.penaltiesAwarded + res.teamStats.away.penaltiesAwarded;
      totalFreePasses += res.teamStats.home.freePassesAwarded + res.teamStats.away.freePassesAwarded;
      totalDefendedViolations +=
        res.teamStats.home.defendedShotViolations + res.teamStats.away.defendedShotViolations;
    }

    const played = world.clubs.length > 1 ? 90 : matches; // approximate; compute exact:
    let exactPlayed = 0;
    for (let i = 0; i < matches; i++) {
      if (world.clubs[i % world.clubs.length]!.id !== world.clubs[(i * 3 + 1) % world.clubs.length]!.id) {
        exactPlayed++;
      }
    }
    void played;

    const avgTeamGoals = totalGoals / (exactPlayed * 2);
    const shootingPct = totalGoals / totalShots;
    const offRebRate = totalOffReb / (totalOffReb + totalDefReb);
    const avgPenPerTeam = totalPenalties / (exactPlayed * 2);
    const avgFreePassPerTeam = totalFreePasses / (exactPlayed * 2);
    const avgDefViolPerTeam = totalDefendedViolations / (exactPlayed * 2);

    // Log diagnostic summary so balance tweaks are transparent.
    console.info(
      `[Balance n=${exactPlayed}] avgGoals/team=${avgTeamGoals.toFixed(2)}, FG%=${(shootingPct * 100).toFixed(1)}%, offReb%=${(offRebRate * 100).toFixed(1)}%, pen/team=${avgPenPerTeam.toFixed(2)}, freePass/team=${avgFreePassPerTeam.toFixed(2)}, defShotViol/team=${avgDefViolPerTeam.toFixed(2)}, home=${(totalGoalsHome / exactPlayed).toFixed(1)} away=${(totalGoalsAway / exactPlayed).toFixed(1)}`,
    );

    // Authentic top-tier indoor korfball ranges.
    expect(avgTeamGoals).toBeGreaterThanOrEqual(15);
    expect(avgTeamGoals).toBeLessThanOrEqual(29);
    expect(shootingPct).toBeGreaterThanOrEqual(0.18);
    expect(shootingPct).toBeLessThanOrEqual(0.36);
    expect(offRebRate).toBeGreaterThanOrEqual(0.18);
    expect(offRebRate).toBeLessThanOrEqual(0.46);
    expect(avgFreePassPerTeam).toBeGreaterThan(0.5);
  });

  it('gives stronger clubs a clear edge over weaker clubs', () => {
    const contender = world.clubs[0]!; // Tier 5
    const underdog = world.clubs[9]!; // Tier 1
    let contenderWins = 0;
    let totalGoalDiff = 0;
    const trials = 40;

    for (let i = 0; i < trials; i++) {
      // Alternate home/away to isolate squad quality from home edge.
      const res =
        i % 2 === 0
          ? simulateMatch(contender, underdog, { seed: 9000 + i })
          : simulateMatch(underdog, contender, { seed: 9000 + i });
      const cGoals = i % 2 === 0 ? res.homeGoals : res.awayGoals;
      const uGoals = i % 2 === 0 ? res.awayGoals : res.homeGoals;
      if (cGoals > uGoals) contenderWins++;
      totalGoalDiff += cGoals - uGoals;
    }

    console.info(
      `[Tier Gap] Tier 5 vs Tier 1: ${contenderWins}/${trials} wins, avg GD=${(totalGoalDiff / trials).toFixed(2)}`,
    );
    expect(contenderWins).toBeGreaterThanOrEqual(28);
    expect(totalGoalDiff / trials).toBeGreaterThan(3);
  });

  it('creates meaningful tactical differences (front defense vs. standard defense)', () => {
    const clubA = structuredClone(world.clubs[2]!);
    const clubB = structuredClone(world.clubs[3]!);

    const stdTactics = structuredClone(clubB.defaultTactics);
    stdTactics.vakTactics.vak1.defenseStyle = 'standard';
    stdTactics.vakTactics.vak2.defenseStyle = 'standard';

    const frontTactics = structuredClone(clubB.defaultTactics);
    frontTactics.vakTactics.vak1.defenseStyle = 'front';
    frontTactics.vakTactics.vak2.defenseStyle = 'front';

    let stdSteals = 0;
    let frontSteals = 0;
    let stdFouls = 0;
    let frontFouls = 0;
    const trials = 30;

    for (let i = 0; i < trials; i++) {
      const rStd = simulateMatch(clubA, clubB, { seed: 12000 + i }, clubA.defaultTactics, stdTactics);
      const rFront = simulateMatch(clubA, clubB, { seed: 12000 + i }, clubA.defaultTactics, frontTactics);
      stdSteals += rStd.teamStats.away.steals;
      frontSteals += rFront.teamStats.away.steals;
      stdFouls += rStd.teamStats.away.foulsCommitted;
      frontFouls += rFront.teamStats.away.foulsCommitted;
    }

    console.info(
      `[Tactics] Standard: steals=${(stdSteals / trials).toFixed(2)}, fouls=${(stdFouls / trials).toFixed(2)} | Front: steals=${(frontSteals / trials).toFixed(2)}, fouls=${(frontFouls / trials).toFixed(2)}`,
    );
    expect(frontSteals).toBeGreaterThan(stdSteals);
    expect(frontFouls).toBeGreaterThan(stdFouls);
  });
});
