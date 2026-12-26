// Builds the site: the client bundle, then an SSR bundle used once to prerender every route
// to static HTML in dist/. No server is needed afterwards; dist/ can go on any static host.
import { licenseAssets } from '../../../docs/licenses/assets.mjs';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';
import { buildConnector } from '../../mcp/scripts/connector.mjs';
import { verifyDist } from './verify-dist.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const ssrOut = join(root, '.ssr-build');

await build({ root, logLevel: 'warn' });
await build({
  root,
  logLevel: 'warn',
  build: { ssr: 'src/entry-server.tsx', outDir: ssrOut, emptyOutDir: true, copyPublicDir: false },
});

try {
  const template = await readFile(join(dist, 'index.html'), 'utf8');
  const { prerenderSite } = await import(pathToFileURL(join(ssrOut, 'entry-server.js')).href);
  const files = await prerenderSite(template, process.env);
  for (const { file, contents } of files) {
    const target = join(dist, file);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, contents);
  }
} finally {
  await rm(ssrOut, { recursive: true, force: true });
}

await mkdir(join(dist, 'licenses'), { recursive: true });
for (const file of licenseAssets(resolve(root, '../..'))) {
  await copyFile(file.absoluteSrc, join(dist, file.relativeDest));
}
await buildConnector(join(dist, 'downloads'));
const report = await verifyDist(dist);
console.warn(
  `Built ${report.pages} pages, ${report.files} files, ${(report.bytes / 1024).toFixed(0)} kB in total ` +
    `(${(report.jsBytes / 1024).toFixed(0)} kB JavaScript, ${(report.cssBytes / 1024).toFixed(0)} kB CSS, ${(report.fontBytes / 1024).toFixed(0)} kB fonts).`,
);
