import { describe, expect, it } from 'vitest';
import {
  SeededRng,
  TUNING,
  applyPostMatchConditions,
  applyRoundEconomy,
  computeRivalPairs,
  expectedAttendance,
  generateLeagueWorld,
  isDerbyClubs,
  isDerbyFixture,
  rivalName,
  simulateMatch,
} from '../engine';
import type { Club, LeagueWorld, PlayerAttributes } from '../engine';
import { migrateSave, SAVE_VERSION } from '../state/persistence';
import type { SaveGameData } from '../state/persistence';

function plainWorld(world: LeagueWorld): LeagueWorld {
  const copy = structuredClone(world);
  for (const c of copy.clubs) delete c.rivalClubId;
  return copy;
}

function makeSave(world: LeagueWorld, club: Club): SaveGameData {
  return {
    id: 'save-rivalry-test',
    name: 'Rivalry Test',
    managerName: 'Coach',
    managedClubId: club.id,
    currentRound: 1,
    updatedAt: new Date().toISOString(),
    version: 16,
    world,
    seasonPlayerStats: {},
    matchSummaries: {},
    seasonHistory: [],
    transferMarket: [],
    difficulty: 'normal',
    boardTargetPosition: 5,
    boardCupTargetRound: 2,
    boardConfidence: 60,
    sacked: false,
    seasonStartAttributes: {} as Record<string, PlayerAttributes>,
  };
}

describe('Rivalries and derby matches', () => {
  it('pairs every club with one local rival deterministically', () => {
    const world = generateLeagueWorld(2026);
    expect(world.clubs).toHaveLength(20);
    for (const club of world.clubs) {
      expect(club.rivalClubId).toBeDefined();
      expect(club.rivalClubId).not.toBe(club.id);
      const rival = world.clubs.find((c) => c.id === club.rivalClubId)!;
      expect(rival.rivalClubId).toBe(club.id);
      expect(rival.division).toBe(club.division);
    }
    // Pairs have a club name lookup.
    expect(rivalName(world.clubs[0]!, world)).toBe(
      world.clubs.find((c) => c.id === world.clubs[0]!.rivalClubId)!.name,
    );
    expect(rivalName({ rivalClubId: undefined }, world)).toBeUndefined();

    // Same-city clubs are paired before the remaining clubs.
    const cityPairs = computeRivalPairs([
      { id: 'a', division: 1, tier: 3, identity: { city: 'Utrecht' } },
      { id: 'b', division: 2, tier: 1, identity: { city: 'Rotterdam' } },
      { id: 'c', division: 1, tier: 2, identity: { city: 'Utrecht' } },
      { id: 'd', division: 1, tier: 4, identity: { city: 'Arnhem' } },
    ]);
    expect(cityPairs.a).toBe('c');
    expect(cityPairs.c).toBe('a');
    expect(cityPairs.b).toBe('d');
    expect(cityPairs.d).toBe('b');
  });

  it('adds derby attendance and gate bonuses without stacking above the cup cap', () => {
    const world = generateLeagueWorld(303);
    const home = world.clubs[0]!;
    const away = world.clubs[1]!;
    expect(isDerbyClubs(home, away)).toBe(true);
    expect(isDerbyClubs(home, world.clubs[2]!)).toBe(false);
    expect(isDerbyFixture({ homeClubId: home.id, awayClubId: away.id }, world)).toBe(true);

    const base = expectedAttendance(home);
    const derby = expectedAttendance(home, { derby: true });
    const cup = expectedAttendance(home, { cup: true });
    const cupDerby = expectedAttendance(home, { cup: true, derby: true });
    expect(derby).toBeGreaterThan(base);
    expect(derby).toBeLessThanOrEqual(Math.round(base * (1 + TUNING.economy.attendanceCupBonus)));
    expect(cupDerby).toBe(cup);

    const result = simulateMatch(home, away, { seed: 42 });
    const withDerby = applyRoundEconomy(world, [result], new SeededRng(77));
    const withoutDerby = applyRoundEconomy(plainWorld(world), [result], new SeededRng(77));
    expect(withDerby.attendanceByClub[home.id]!).toBeGreaterThan(
      withoutDerby.attendanceByClub[home.id]!,
    );
    expect(withDerby.gateByClub[home.id]!).toBeGreaterThan(
      withoutDerby.gateByClub[home.id]!,
    );
    // Cup + derby does not stack past the cup attendance bonus.
    const cupDerbyEco = applyRoundEconomy(world, [result], new SeededRng(77), {
      cupHomeClubIds: [home.id],
    });
    const cupPlainEco = applyRoundEconomy(plainWorld(world), [result], new SeededRng(77), {
      cupHomeClubIds: [home.id],
    });
    expect(cupDerbyEco.attendanceByClub[home.id]).toBe(cupPlainEco.attendanceByClub[home.id]);
  });

  it('gives both teams a small morale effect from a derby result', () => {
    const world = generateLeagueWorld(404);
    const home = world.clubs[0]!;
    const away = world.clubs[1]!;
    expect(isDerbyClubs(home, away)).toBe(true);
    const result = simulateMatch(home, away, { seed: 7, allowDraw: false });
    expect(result.homeGoals).not.toBe(result.awayGoals);
    const plain = plainWorld(world);
    const derby = structuredClone(world);
    for (const w of [plain, derby]) {
      for (const c of w.clubs) {
        for (const p of c.roster) {
          p.morale = 50;
          p.form = 50;
          p.fitness = 100;
          p.injuryMatches = 0;
          p.traits = [];
        }
      }
    }
    applyPostMatchConditions(plain, result, new SeededRng(11));
    applyPostMatchConditions(derby, result, new SeededRng(11));
    const homeId = home.id;
    const awayId = away.id;
    const plainHome = plain.clubs.find((c) => c.id === homeId)!.roster;
    const derbyHome = derby.clubs.find((c) => c.id === homeId)!.roster;
    const plainAway = plain.clubs.find((c) => c.id === awayId)!.roster;
    const derbyAway = derby.clubs.find((c) => c.id === awayId)!.roster;
    const homeWon = result.homeGoals > result.awayGoals;
    const homeIdx = derbyHome.findIndex((p, i) => p.injuryMatches === 0 && plainHome[i]!.injuryMatches === 0);
    const awayIdx = derbyAway.findIndex((p, i) => p.injuryMatches === 0 && plainAway[i]!.injuryMatches === 0);
    expect(homeIdx).toBeGreaterThanOrEqual(0);
    expect(awayIdx).toBeGreaterThanOrEqual(0);
    if (homeWon) {
      expect(derbyHome[homeIdx]!.morale).toBe(plainHome[homeIdx]!.morale + TUNING.rivalries.moraleWinBonus);
      expect(derbyAway[awayIdx]!.morale).toBe(plainAway[awayIdx]!.morale - TUNING.rivalries.moraleLossDrop);
    } else {
      expect(derbyHome[homeIdx]!.morale).toBe(plainHome[homeIdx]!.morale - TUNING.rivalries.moraleLossDrop);
      expect(derbyAway[awayIdx]!.morale).toBe(plainAway[awayIdx]!.morale + TUNING.rivalries.moraleWinBonus);
    }
  });

  it('migrates old saves with local rivals for every club', () => {
    const world = generateLeagueWorld(505);
    const club = world.clubs[0]!;
    const save = makeSave(world, club);
    for (const c of save.world.clubs) delete c.rivalClubId;
    const migrated = migrateSave(save);
    expect(migrated.version).toBe(SAVE_VERSION);
    for (const c of migrated.world.clubs) {
      expect(c.rivalClubId).toBeDefined();
      expect(c.rivalClubId).not.toBe(c.id);
      const rival = migrated.world.clubs.find((x) => x.id === c.rivalClubId)!;
      expect(rival.rivalClubId).toBe(c.id);
    }
  });
});
