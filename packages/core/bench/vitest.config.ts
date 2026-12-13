import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/** `pnpm --filter @yapshelf/core bench`: measures the core at library scale and prints a report. */
export default defineConfig({
  root: fileURLToPath(new URL('..', import.meta.url)),
  test: {
    include: ['bench/**/*.perf.ts'],
    environment: 'node',
    pool: 'forks',
    // Lets the benchmark force garbage collection so heap deltas mean something.
    execArgv: ['--expose-gc'],
    testTimeout: 600_000,
    fileParallelism: false,
  },
});
