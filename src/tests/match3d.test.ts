import { describe, expect, it } from 'vitest';
import { generateLeagueWorld, KorfballMatchSimulator, KORF_POSITIONS, type MatchEvent } from '../engine';
import { eventsSince, korfNear, latestShot, passPath, RIM_AT, shotPath, toWorld } from '../ui/match3d/motion';

const korf = KORF_POSITIONS.right;
const from = { x: korf.x - 6, y: korf.y };

describe('3D match motion', () => {
  it('drops a goal through the korf and bounces a miss to the rebound spot', () => {
    const rim = korfNear(from);
    expect(shotPath(from, true, from)(RIM_AT)).toEqual(rim);
    expect(shotPath(from, true, from)(1).y).toBeLessThan(rim.y);
    const landing = { x: korf.x - 2, y: korf.y + 1 };
    const end = shotPath(from, false, landing)(1);
    expect(end.x).toBeCloseTo(toWorld(landing).x);
    expect(end.z).toBeCloseTo(toWorld(landing).z);
  });

  it('arcs a pass above its two players', () => {
    const path = passPath(from, { x: from.x, y: from.y + 6 });
    expect(path(0.5).y).toBeGreaterThan(path(0).y);
    expect(path(1).z).toBeCloseTo(path(0).z + 6);
  });

  it('finds every goal of a real match among the new events', () => {
    const world = generateLeagueWorld(5);
    const sim = new KorfballMatchSimulator(world.clubs[0]!, world.clubs[1]!, { seed: 9 });
    let last: MatchEvent | undefined;
    let goals = 0;
    while (sim.step()) {
      const events = sim.getLiveState().recentEvents;
      const shot = latestShot(eventsSince(events, last));
      if (shot?.scored) goals++;
      last = events[events.length - 1];
    }
    const result = sim.getResult();
    expect(goals).toBe(result.homeGoals + result.awayGoals);
  });
});
