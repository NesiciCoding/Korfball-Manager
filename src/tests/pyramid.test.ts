import { describe, expect, it } from 'vitest';
import {
  classSize,
  compareAcrossPoules,
  createPyramid,
  PYRAMID,
  rankPoule,
  simulatePyramidSeason,
  type ClassId,
  type PouleMatch,
  type PyramidSeasonResult,
  type PyramidState,
} from '../engine/season/pyramid';
import { SeededRng } from '../engine/rng';

const CLUBS = Array.from({ length: 276 }, (_, i) => ({ id: `c${i + 1}`, strength: 90 - i * 0.2 }));

const members = (s: PyramidState, id: ClassId) => s.poules[id].flat();
const position = (r: PyramidSeasonResult, id: ClassId, pos: number) =>
  r.tables[id].map((poule) => poule[pos - 1]!.teamId);

function checkStructure(state: PyramidState) {
  const seen = new Set<string>();
  for (const c of PYRAMID) {
    expect(members(state, c.id).length, c.id).toBe(classSize(c.id));
    for (const poule of state.poules[c.id]) {
      expect(poule.length, c.id).toBe(c.pouleSize);
      expect(new Set(poule.map((id) => state.teams.get(id)!.clubId)).size, c.id).toBe(c.pouleSize);
    }
    for (const id of members(state, c.id)) {
      expect(seen.has(id), `${id} twice`).toBe(false);
      seen.add(id);
      const team = state.teams.get(id)!;
      expect(team.category === 'first').toBe(c.ladder === 'standard');
      if (c.id.endsWith('-hk') && c.ladder.startsWith('u')) expect(team.number).toBe(1);
    }
  }
  // The reserve Korfbal League follows the first teams.
  const clubsOf = (id: ClassId) => members(state, id).map((t) => state.teams.get(t)!.clubId).sort();
  if (state.season > 1) expect(clubsOf('r-kl')).toEqual(clubsOf('kl'));
}

describe('KNKV indoor pyramid', () => {
  it('keeps every class at its regulation size over ten seasons', () => {
    let state = createPyramid(CLUBS, 1);
    checkStructure(state);
    for (let season = 0; season < 10; season++) {
      state = simulatePyramidSeason(state, 100 + season).next;
      checkStructure(state);
    }
  });

  it('keeps the class sizes when results are pure chance', () => {
    // Coin-flip results move far more clubs, so reserve places open up and overflow.
    for (const seed of [5, 6, 7]) {
      const rng = new SeededRng(seed);
      let state = createPyramid(CLUBS, seed);
      for (let season = 0; season < 15; season++) {
        state = simulatePyramidSeason(state, season, () => {
          const home = rng.int(10, 30);
          return { homeGoals: home, awayGoals: home + (rng.chance(0.5) ? 1 : -1) };
        }).next;
        checkStructure(state);
      }
    }
  });

  it('applies the promotion and relegation rules of the standard classes', () => {
    const result = simulatePyramidSeason(createPyramid(CLUBS, 2), 3);
    const next = (id: ClassId) => new Set(members(result.next, id));
    const moved = (ids: string[], to: ClassId) => ids.forEach((id) => expect(next(to).has(id), `${id} -> ${to}`).toBe(true));

    moved(position(result, 'kl', 10), 'kl2');
    moved(position(result, 'kl2', 1), 'kl');
    moved([result.klPromotionWinner], 'kl');
    moved([...position(result, 'kl2', 9), ...position(result, 'kl2', 10)], 'hk');
    moved(position(result, 'hk', 1), 'kl2');
    moved([...position(result, 'hk', 7), ...position(result, 'hk', 8)], 'ok');
    moved(position(result, 'ok', 1), 'hk');
    moved([...position(result, 'ok', 7), ...position(result, 'ok', 8)], '1e');
    moved(position(result, '1e', 1), 'ok');
    moved([...position(result, '1e', 7), ...position(result, '1e', 8)], '2e');
    moved([...position(result, '2e', 1), ...position(result, '2e', 2)], '1e');
    moved([...position(result, '2e', 7), ...position(result, '2e', 8)], '3e');
    moved(position(result, '3e', 1), '2e');
    expect(position(result, '3e', 2).filter((id) => next('2e').has(id))).toHaveLength(6);
    moved(position(result, 'u19-hk', 8), 'u19-1e');
  });

  it('breaks ties on the mutual matches before the overall goal difference', () => {
    const match = (homeId: string, awayId: string, homeGoals: number, awayGoals: number): PouleMatch => ({
      homeId,
      awayId,
      homeGoals,
      awayGoals,
    });
    // a and b both have 4 points: b has the far better goal difference, a won their match.
    const table = rankPoule(['a', 'b', 'c', 'd'], [
      match('a', 'b', 11, 10),
      match('a', 'c', 9, 10),
      match('a', 'd', 10, 9),
      match('b', 'c', 30, 10),
      match('b', 'd', 30, 10),
      match('c', 'd', 9, 10),
    ]);
    expect(table.slice(0, 2).map((r) => r.teamId)).toEqual(['a', 'b']);
  });

  it('compares teams of different poule sizes over 14 matches', () => {
    const seven = { teamId: 'seven', played: 12, points: 18, goalsFor: 200, goalsAgainst: 180 };
    const eight = { teamId: 'eight', played: 14, points: 20, goalsFor: 240, goalsAgainst: 200 };
    expect(compareAcrossPoules(seven, eight)).toBeLessThan(0);
  });
});
