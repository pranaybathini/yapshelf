// Works out the two graphs on the home page from the sample library, so they show what the app really finds:
// the same chats, the same links and the same topics. Run after a change to the samples: node scripts/hero-graph.mjs
import 'fake-indexeddb/auto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'vite';

const root = join(import.meta.dirname, '..');
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const load = (path) => vite.ssrLoadModule(path);

const { Repository } = await load('@yapshelf/core/db');
const { seedDemoLibrary } = await load('/src/app/demo.ts');
const { heroGraph } = await load('/src/components/hero/from-library.ts');
const { liveGraph } = await load('/src/components/graph/from-library.ts');

const repo = new Repository();
await seedDemoLibrary(repo, Date.UTC(2026, 11, 26));
const snapshot = await repo.snapshot();
const graph = heroGraph(snapshot);
const live = liveGraph(snapshot);
const write = (folder, type, name, data) =>
  writeFile(
    join(root, 'src/components', folder, 'graph-data.ts'),
    `// Made by scripts/hero-graph.mjs from the sample library. Do not edit by hand.\nimport type { ${type} } from './from-library';\n\nexport const ${name}: ${type} = ${JSON.stringify(data)};\n`,
  );
await write('hero', 'HeroGraph', 'HERO_GRAPH', graph);
await write('graph', 'LiveGraph', 'LIVE_GRAPH', live);
console.warn(`${graph.chats.length} chats, ${graph.links.length} links, ${graph.topics.map((t) => `${t.name} (${t.chats})`).join(', ')}`);
console.warn(`${live.nodes.length} nodes to walk through, ${live.topics.map((t) => t.name).join(', ')}`);
await vite.close();
process.exit(0);
