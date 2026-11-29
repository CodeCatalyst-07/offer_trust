import { defineConfig } from 'vitest/config';

// `npm run test:perf`. Timing assertions only. They depend on how fast the machine is, so they
// are not part of `npm run check` or CI. The bounds are generous: they catch a function that
// has become slow in the worst case (backtracking, quadratic work), not a small slowdown.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/perf/**/*.perf.ts'],
    testTimeout: 60_000,
  },
});
