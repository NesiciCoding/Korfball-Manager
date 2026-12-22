import { describe, expect, it } from 'vitest';
import { KORF, LOOP_SECONDS, sequenceAt } from '../ui/prototype3d/sim';

describe('3D prototype sequence', () => {
  it('stays on the court, scores once per loop and arcs the ball over the korf', () => {
    let highest = 0;
    for (let t = 0; t < LOOP_SECONDS * 2; t += 0.05) {
      const { players, ball } = sequenceAt(t);
      for (const p of players) {
        expect(Math.abs(p.pos.x)).toBeLessThanOrEqual(20);
        expect(Math.abs(p.pos.z)).toBeLessThanOrEqual(10);
      }
      highest = Math.max(highest, ball.y);
    }
    expect(highest).toBeGreaterThan(KORF.y + 1);
    expect(sequenceAt(LOOP_SECONDS * 2 - 0.01).goals).toBe(2);
  });
});
