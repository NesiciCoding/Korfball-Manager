import { describe, expect, it } from 'vitest';
import {
  generateLeagueWorld,
  preparationInjuryMultiplier,
  preparationRecovery,
  scoutedWeakSpots,
  scoutingCost,
  setPieceEdge,
  TUNING,
} from '../engine';

describe('match preparation', () => {
  const world = generateLeagueWorld(11);
  const [mine, theirs] = world.clubs;

  it('changes nothing in a normal week', () => {
    expect([preparationRecovery(mine!), preparationInjuryMultiplier(mine!), setPieceEdge(mine!), scoutingCost(mine!)]).toEqual([0, 1, 1, 0]);
    expect(scoutedWeakSpots(mine!, theirs!)).toEqual([]);
  });

  it('trades recovery for set pieces, and training for rest', () => {
    expect(setPieceEdge({ preparation: 'set_pieces' })).toBeGreaterThan(1);
    expect(preparationRecovery({ preparation: 'set_pieces' })).toBeLessThan(0);
    expect(preparationRecovery({ preparation: 'rest' })).toBeGreaterThan(0);
  });

  it('charges for scouting only without a scout', () => {
    const scouting = { ...mine!, preparation: 'scouting' as const };
    expect(scoutingCost(scouting)).toBe(TUNING.preparation.scoutingCost);
    expect(scoutingCost({ ...scouting, staff: [{ id: 's', role: 'scout', name: 'S', rating: 3, weeklyWage: 1 }] })).toBe(0);
    expect(scoutedWeakSpots(scouting, theirs!)).toHaveLength(2);
  });
});
