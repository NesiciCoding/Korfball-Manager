import { describe, expect, it } from 'vitest';
import { generateLeagueWorld, KorfballMatchSimulator, KORF_POSITIONS, type MatchEvent } from '../engine';
import { eventsSince, korfNear, latestShot, passPath, RIM_AT, shotPath, timeLeft, toWorld } from '../ui/match3d/motion';
import { actionPose, stancePose, turnToward } from '../ui/match3d/pose';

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

describe('3D player poses', () => {
  it('swings the legs and arms against each other when running', () => {
    const p = stancePose('run', Math.PI / 2);
    expect(p.leftHip).toBeGreaterThan(0);
    expect(p.rightHip).toBeLessThan(0);
    expect(p.leftArm).toBeLessThan(0);
  });

  it('raises both arms overhead to shoot and returns afterwards', () => {
    const base = stancePose('hold', 0);
    expect(actionPose(base, 'shoot', 0.5).leftArm).toBeGreaterThan(2.5);
    expect(actionPose(base, 'shoot', 1)).toEqual(base);
    expect(actionPose(base, 'shoot', -0.5)).toEqual(base);
  });

  it('turns the short way round', () => {
    expect(turnToward(3, -3, 0.1)).toBeCloseTo(3.1);
    expect(turnToward(0, 0.05, 1)).toBeCloseTo(0.05);
  });
});

describe('3D scoreboard clock', () => {
  it('counts down each half', () => {
    expect(timeLeft(1, 0)).toBe('25:00');
    expect(timeLeft(1, 61)).toBe('23:59');
    expect(timeLeft(2, 1500)).toBe('25:00');
    expect(timeLeft(2, 3000)).toBe('00:00');
    expect(timeLeft(3, 3100)).toBe('GOLDEN GOAL');
  });
});
