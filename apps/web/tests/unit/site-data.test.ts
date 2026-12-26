import { Repository, YapShelfDB } from '@yapshelf/core/db';
import { PROVIDER_LABELS } from '@yapshelf/core/schema';
import { seedDemoLibrary } from '../../src/app/demo';
import { heroGraph } from '../../src/components/hero/from-library';
import { HERO_GRAPH } from '../../src/components/hero/graph-data';
import { PROVIDER_NAMES } from '../../src/site/apps';

it('calls the apps what the library calls them', () => {
  expect(PROVIDER_NAMES).toEqual(PROVIDER_LABELS);
});

it('opens with a picture of what the app really finds in the sample chats', async () => {
  const repo = new Repository(new YapShelfDB('hero-test'));
  await seedDemoLibrary(repo, Date.UTC(2026, 11, 26));
  // If this fails after a change to the samples, run: node scripts/hero-graph.mjs
  expect(HERO_GRAPH).toEqual(heroGraph(await repo.snapshot()));
});
