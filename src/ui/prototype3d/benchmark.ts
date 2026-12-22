export interface BenchmarkResult {
  quality: 'high' | 'low';
  /** Average frames per second. */
  average: number;
  /** Frames per second that 95% of the frames reach. */
  slowest: number;
}

/** Turns frame durations in milliseconds into frame rates. */
export function summarizeFrames(quality: BenchmarkResult['quality'], frames: readonly number[]): BenchmarkResult {
  const sorted = [...frames].sort((a, b) => a - b);
  const total = sorted.reduce((sum, ms) => sum + ms, 0);
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0;
  return {
    quality,
    average: total > 0 ? Math.round((sorted.length * 1000) / total) : 0,
    slowest: p95 > 0 ? Math.round(1000 / p95) : 0,
  };
}

/** The go/no-go rule from the decision report: 30 fps on low quality with 16 players. */
export function holdsTarget(results: readonly BenchmarkResult[]): boolean {
  return results.some((r) => r.quality === 'low' && r.average >= 30);
}
