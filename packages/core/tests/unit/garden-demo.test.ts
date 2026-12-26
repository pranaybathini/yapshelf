import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { importFromBytes } from '../../src/import/files';
import { buildGraph } from '../../src/graph';
import { libraryStats } from '../../src/stats';
import { emptySnapshot } from '../../src/snapshot';

it('imports the user walkthrough without skipped records and exercises the full graph', () => {
  const file = readFileSync(new URL('../../../../docs/qa/fixtures/garden-demo.json', import.meta.url));
  const result = importFromBytes(file, 'garden-demo.json');
  expect(result.skipped).toBe(0);
  expect(result.conversations).toHaveLength(90);
  expect(result.extras?.prompts).toHaveLength(1);
  const graph = buildGraph({ ...emptySnapshot(), ...result.extras, conversations: result.conversations });
  expect(graph.nodes).toHaveLength(108);
  expect(graph.clusters.length).toBeGreaterThan(0);
  const terms = libraryStats(result.conversations, { terms: 32 }).topTerms;
  expect(terms).toContainEqual({ term: 'garden', conversations: 90 });
  expect(terms).toContainEqual({ term: 'orchard', conversations: 10 });
});
