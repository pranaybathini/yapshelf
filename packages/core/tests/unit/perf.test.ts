import { describe, expect, it } from 'vitest';
import { QUERIES, median, percentile, time } from '../../bench/measure';
import { buildContextPackage } from '../../src/context';
import { LibraryIndex } from '../../src/search';
import { LibraryView } from '../../src/snapshot';
import { syntheticLibrary } from '../fixtures/synthetic';

/**
 * A smoke test for performance regressions on a mid-size library. Thresholds are many
 * times the measured numbers (see `pnpm --filter @yapshelf/core bench`) so slow CI machines
 * do not fail it; it catches accidental quadratic behaviour, not small slowdowns.
 */
describe('performance (smoke)', () => {
  const lib = syntheticLibrary({ conversations: 200, messagesPerConversation: 15, items: 1_000, projects: 5, seed: 99 });

  it('builds the index, answers queries and builds a context package quickly', () => {
    const built = time(() => new LibraryIndex(lib));
    expect(built.value.size).toBe(200 + 3_000 + 1_000);
    expect(built.ms).toBeLessThan(5_000);

    const latencies = QUERIES.map((q) => time(() => built.value.search(q)).ms);
    expect(median(latencies)).toBeLessThan(50);
    expect(percentile(latencies, 95)).toBeLessThan(250);

    const view = new LibraryView(lib);
    const ctx = time(() => buildContextPackage(view, { projectId: lib.projects[0]!.id, now: new Date(0) }));
    expect(ctx.value.chars).toBeLessThanOrEqual(24_000);
    expect(ctx.ms).toBeLessThan(1_500);
  });
});
