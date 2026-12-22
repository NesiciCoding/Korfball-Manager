import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/tests/**/*.test.ts'],
    // CI runners are slower than local machines, so the full-season and
    // Monte Carlo simulation tests can take more than the default 5 seconds.
    testTimeout: 60_000,
  },
});
