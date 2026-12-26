import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build } from 'vite';
import { offlineExcalidraw } from '../vite/offline-excalidraw.mjs';

let folder: string;
const files = new Map<string, string>();

async function read(dir: string, root = dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await read(path, root);
    else files.set(relative(root, path), await readFile(path, 'latin1'));
  }
}

const bundle = async (source: string, name: string) => {
  // Inside the package, so that its dependencies are found.
  const root = await mkdtemp(join(import.meta.dirname, '../node_modules/.board-'));
  await writeFile(join(root, 'index.html'), '<script type="module" src="./main.js"></script>');
  await writeFile(join(root, 'main.js'), source);
  const outDir = join(folder, name);
  await build({ root, logLevel: 'error', configFile: false, plugins: [offlineExcalidraw()], build: { outDir, emptyOutDir: true, chunkSizeWarningLimit: 9999 } }).finally(() => rm(root, { recursive: true }));
  return outDir;
};

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'board-'));
  await read(await bundle("import('@excalidraw/excalidraw').then((m) => (window.board = m));", 'with'));
}, 90_000);
afterAll(() => rm(folder, { recursive: true, force: true }));

describe('the drawing board in a build', () => {
  const code = () => [...files].filter(([name]) => name.endsWith('.js')).map(([, text]) => text).join('\n');
  const found = (pattern: RegExp) => [...code().matchAll(pattern)].map((m) => code().slice(m.index - 40, m.index + 60));

  it('asks no other server for fonts, scripts, libraries or anything else', () => {
    expect(found(/EXCALIDRAW_ASSET_PATH/g).length).toBeGreaterThan(0);
    expect(found(/esm\.sh|(?:json|oss-ai|oss-collab)\.excalidraw\.com|cloudfunctions\.net|firebaseio\.com|platform\.twitter\.com|embed\.reddit\.com/g)).toEqual([]);
    expect(found(/<script[^>]{0,80} src=\\?"/g)).toEqual([]);
    expect(found(/AIza[\w-]{20}/g)).toEqual([]);
  });

  it('runs under a policy without eval, and leaves out the font tool that needs WebAssembly', () => {
    // What resizes pictures knows WebAssembly too, and does without it.
    expect(found(/\bnew Function\(|\beval\(|WebAssembly\.instantiateStreaming/g)).toEqual([]);
  });

  it('brings its fonts along, without those that are left out', () => {
    const fonts = [...files.keys()].filter((name) => name.startsWith('excalidraw/fonts/'));
    expect(fonts.map((name) => name.split('/')[2])).toEqual(expect.arrayContaining(['Excalifont', 'Nunito', 'ComicShanns']));
    // Every font the code asks for is there.
    const asked = [...code().matchAll(/\.\/fonts\/([\w/.-]+\.woff2)/g)].map((m) => `excalidraw/fonts/${m[1]}`);
    expect(asked.length).toBeGreaterThan(15);
    expect(asked.filter((name) => !files.has(name))).toEqual([]);
    expect(fonts.some((name) => /Xiaolai|Liberation/.test(name))).toBe(false);
  });

  it('has the words of the board in English only', () => {
    const locales = [...files.keys()].filter((name) => /(?:^|\/)[a-z]{2,3}-[A-Z]{2}-/.test(name));
    expect(locales).toEqual([]);
    expect([...files.keys()].some((name) => /\/en-\w+/.test(name))).toBe(true);
  });

  it('adds nothing to a build that has no board', async () => {
    const out = await bundle('console.log(1)', 'without');
    expect(await readdir(out)).not.toContain('excalidraw');
  });

  it('stops the build when a new version of the board has other code', () => {
    const transform = offlineExcalidraw().transform as (code: string, id: string) => unknown;
    expect(() => transform('var a=1;ASSETS_FALLBACK_URL', '/x/node_modules/@excalidraw/excalidraw/dist/prod/chunk-NEW.js')).toThrow(/offline-excalidraw/);
  });
});
