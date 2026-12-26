import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { zipSync } from 'fflate';
import { rolldown } from 'rolldown';
import { renderNotices } from '../../../docs/licenses/notices.mjs';

const own = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = resolve(own, '../..');

/** The folder of the package that a file belongs to, or undefined for our own code. */
function packageOf(file) {
  if (!file.includes('/node_modules/')) return undefined;
  let dir = dirname(file);
  // Some packages have small package.json files inside, without a name.
  while (!dir.endsWith('/node_modules')) {
    if (existsSync(join(dir, 'package.json')) && /\/node_modules\/(?:@[^/]+\/)?[^/]+$/.test(dir)) return dir;
    dir = dirname(dir);
  }
  throw new Error('No package for ' + file);
}

/** The server with everything it uses in one file, and the packages that went into it. */
async function bundle() {
  const build = await rolldown({ input: join(own, 'src/index.ts'), platform: 'node', cwd: own, external: /^node:/ });
  const { output } = await build.generate({ format: 'esm', minify: false, codeSplitting: false, banner: '#!/usr/bin/env node' });
  await build.close();
  if (output.length !== 1) throw new Error('The server is more than one file.');
  const packages = new Set(output[0].moduleIds.map((id) => packageOf(id.replace(/^\0/, '').split('?')[0])).filter(Boolean));
  // The bundler names each module by its path, from this folder upwards.
  return { code: output[0].code, notices: renderNotices([{ path: own, dependencies: Object.fromEntries([...packages].map((path) => [path, { path }])) }]) };
}

export async function buildConnector(folder) {
  const { code, notices } = await bundle();
  const text = new TextEncoder();
  const zip = zipSync(
    {
      'manifest.json': await readFile(join(own, 'manifest.json')),
      'icon.png': await readFile(join(root, 'apps/extension/public/icon/128.png')),
      LICENSE: await readFile(join(root, 'LICENSE')),
      'THIRD-PARTY-NOTICES.txt': text.encode(notices),
      'server/index.mjs': text.encode(code),
    },
    // The same files give the same bundle, whenever it is built.
    { level: 9, mtime: new Date(2026, 0, 1) },
  );
  await mkdir(folder, { recursive: true });
  const files = [
    ['yapshelf-mcp.mjs', text.encode(code)],
    ['yapshelf.mcpb', zip],
  ];
  for (const [name, bytes] of files) await writeFile(join(folder, name), bytes);
  return files.map(([name, bytes]) => ({ name, bytes: bytes.length }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const { name, bytes } of await buildConnector(join(own, 'dist'))) process.stdout.write(`dist/${name}  ${Math.round(bytes / 1024)} kB\n`);
}
