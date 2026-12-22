import { describe, expect, it } from 'vitest';
import { holdsTarget, summarizeFrames } from '../ui/prototype3d/benchmark';

describe('3D benchmark', () => {
  it('reports the average and the slow frames', () => {
    const frames = [...Array<number>(90).fill(20), ...Array<number>(10).fill(50)];
    expect(summarizeFrames('low', frames)).toEqual({ quality: 'low', average: 43, slowest: 20 });
  });

  it('judges the target on low quality', () => {
    expect(holdsTarget([summarizeFrames('high', [10]), summarizeFrames('low', [50])])).toBe(false);
    expect(holdsTarget([summarizeFrames('low', [25])])).toBe(true);
  });
});
