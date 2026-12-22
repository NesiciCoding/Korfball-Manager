import { beforeEach, describe, expect, it } from 'vitest';
import {
  advanceWorldToNextSeason,
  applyWeeklyTraining,
  generateLeagueWorld,
  SeededRng,
  TUNING,
} from '../engine';
import type { Club, ConditionReport, Player, PlayerAttributes } from '../engine';
import { SAVE_VERSION } from '../state/persistence';
import type { SaveGameData } from '../state/persistence';
import { useGameStore } from '../state/gameStore';

/** RNG stub that always trains the first attribute of the focus list. */
const alwaysTrain = {
  chance: () => true,
  int: (min: number) => min,
  pick: <T,>(items: readonly T[]): T => items[0]!,
} as unknown as SeededRng;

function makePlayer(base: Player, id: string, attributes: Partial<PlayerAttributes>): Player {
  return {
    ...structuredClone(base),
    id,
    age: 20,
    potential: 99,
    trainingFocus: undefined,
    attributes: { ...structuredClone(base.attributes), shooting: 50, marking: 50, ...attributes },
  };
}

describe('Individual training plans', () => {
  beforeEach(() => {
    useGameStore.setState({ activeSave: null, statusMessage: null, liveFixtureId: null });
  });

  it('uses a player personal focus instead of the club focus', () => {
    const world = generateLeagueWorld(2468);
    const base = world.clubs[0]!.roster[0]!;
    const attacker = makePlayer(base, 'train-attacker', {});
    attacker.trainingFocus = 'attack';
    const defender = makePlayer(base, 'train-defender', {});
    const club: Club = {
      ...world.clubs[0]!,
      trainingFocus: 'defense',
      roster: [attacker, defender],
    };
    const report: ConditionReport = { injuries: [], trainingGains: [] };
    applyWeeklyTraining(club, alwaysTrain, report);

    // Attack focus improves shooting; club defense focus improves marking.
    expect(attacker.attributes.shooting).toBe(51);
    expect(attacker.attributes.marking).toBe(50);
    expect(defender.attributes.marking).toBe(51);
    expect(defender.attributes.shooting).toBe(50);
    // The weekly report lists the attribute each player improved.
    expect(report.trainingGains).toContainEqual({
      playerId: 'train-attacker',
      clubId: club.id,
      attribute: 'shooting',
      amount: 1,
    });
    expect(report.trainingGains).toContainEqual({
      playerId: 'train-defender',
      clubId: club.id,
      attribute: 'marking',
      amount: 1,
    });
  });

  it('gives young players more growth with the youth personal focus', () => {
    const world = generateLeagueWorld(123);
    const base = world.clubs[0]!.roster[0]!;
    const focused = makePlayer(base, 'train-youth', {});
    focused.trainingFocus = 'youth';
    const balanced = makePlayer(base, 'train-balanced', {});
    const club: Club = { ...world.clubs[0]!, trainingFocus: 'balanced', roster: [focused, balanced] };
    applyWeeklyTraining(club, alwaysTrain);
    expect(focused.attributes.shooting).toBe(51);
    expect(balanced.attributes.shooting).toBe(51);

    // With a chance-based RNG, youth focus trains much more often for under-24 players.
    let focusedGains = 0;
    let balancedGains = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const a = makePlayer(base, `train-y-${seed}`, {});
      a.trainingFocus = 'youth';
      const b = makePlayer(base, `train-b-${seed}`, {});
      const c: Club = { ...world.clubs[0]!, trainingFocus: 'balanced', roster: [a, b] };
      const rng = new SeededRng(seed);
      const beforeA = a.attributes.shooting + a.attributes.composure + a.attributes.cutting + a.attributes.passing;
      const beforeB = b.attributes.shooting + b.attributes.composure + b.attributes.cutting + b.attributes.passing;
      applyWeeklyTraining(c, rng);
      const afterA = a.attributes.shooting + a.attributes.composure + a.attributes.cutting + a.attributes.passing;
      const afterB = b.attributes.shooting + b.attributes.composure + b.attributes.cutting + b.attributes.passing;
      focusedGains += afterA - beforeA;
      balancedGains += afterB - beforeB;
    }
    expect(focusedGains).toBeGreaterThan(balancedGains);
  });

  it('keeps a personal focus through the season rollover', () => {
    const world = generateLeagueWorld(777);
    const club = world.clubs[0]!;
    const player = club.roster.find((p) => p.age <= 25)!;
    player.trainingFocus = 'fitness';
    const { world: next } = advanceWorldToNextSeason(world, new SeededRng(55), { excludeClubId: club.id });
    const kept = next.clubs.find((c) => c.id === club.id)!.roster.find((p) => p.id === player.id);
    expect(kept).toBeDefined();
    expect(kept!.trainingFocus).toBe('fitness');
  });

  it('sets and clears a personal focus in the game store', async () => {
    const world = generateLeagueWorld(321);
    const club = world.clubs[0]!;
    const player = club.roster[0]!;
    const save = {
      id: 'save-training-test',
      name: 'Training Test',
      managerName: 'Coach',
      managedClubId: club.id,
      currentRound: 1,
      updatedAt: new Date().toISOString(),
      version: SAVE_VERSION,
      world,
      seasonPlayerStats: {},
      matchSummaries: {},
      seasonHistory: [],
      transferMarket: [],
    } as SaveGameData;
    useGameStore.setState({ activeSave: save, statusMessage: null });

    const set = await useGameStore.getState().setPlayerTrainingFocus(player.id, 'attack');
    expect(set.ok).toBe(true);
    const updated = useGameStore
      .getState()
      .activeSave!.world.clubs.find((c) => c.id === club.id)!
      .roster.find((p) => p.id === player.id)!;
    expect(updated.trainingFocus).toBe('attack');
    expect(useGameStore.getState().statusMessage).toMatch(/attack focus/i);

    const cleared = await useGameStore.getState().setPlayerTrainingFocus(player.id, null);
    expect(cleared.ok).toBe(true);
    const clearedPlayer = useGameStore
      .getState()
      .activeSave!.world.clubs.find((c) => c.id === club.id)!
      .roster.find((p) => p.id === player.id)!;
    expect(clearedPlayer.trainingFocus).toBeUndefined();
    // The club focus is untouched.
    expect(useGameStore.getState().activeSave!.world.clubs.find((c) => c.id === club.id)!.trainingFocus).toBe(
      club.trainingFocus ?? 'balanced',
    );
    expect(TUNING.growth.weeklyTrainChance).toBeGreaterThan(0);
  });
});
