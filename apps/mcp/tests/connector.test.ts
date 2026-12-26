import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildConnector } from '../scripts/connector.mjs';
import { VERSION } from '../src/version';
import { call, EVENT_CONV, fixtureSnapshot, tempFolder, writeLibrary } from './fixture';

/** What people download: it has to work in a folder with nothing else in it. */
let dir: string;
let cleanup: () => Promise<void>;
let files: Record<string, Uint8Array>;
beforeAll(async () => {
  ({ dir, cleanup } = await tempFolder());
  await buildConnector(path.join(dir, 'out'));
  files = unzipSync(await readFile(path.join(dir, 'out/yapshelf.mcpb')));
  await mkdir(path.join(dir, 'library'));
  await writeLibrary(path.join(dir, 'library'), fixtureSnapshot());
}, 60_000);
afterAll(() => cleanup());

async function run(command: string, args: string[], env: Record<string, string> = {}) {
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StdioClientTransport({ command, args, env: { PATH: process.env.PATH ?? '', ...env }, stderr: 'ignore' }));
  return client;
}

it('is one file that needs nothing but Node', async () => {
  const client = await run(process.execPath, [path.join(dir, 'out/yapshelf-mcp.mjs'), '--library', path.join(dir, 'library')]);
  try {
    expect((await call(client, 'search_conversations', { query: 'zanzibar' })).text).toContain(EVENT_CONV);
  } finally {
    await client.close();
  }
});

it('installs in an app from its manifest, and is read-only when you say so', async () => {
  const manifest = JSON.parse(strFromU8(files['manifest.json']!)) as {
    manifest_version: string;
    version: string;
    author: { name: string };
    icon: string;
    tools: { name: string; description: string }[];
    server: { entry_point: string; mcp_config: { command: string; args: string[]; env: Record<string, string> } };
    user_config: Record<string, { type: string; required?: boolean; default?: unknown }>;
  };
  expect(manifest).toMatchObject({ manifest_version: '0.3', version: VERSION, author: { name: expect.any(String) as string } });
  expect(manifest.user_config).toMatchObject({ library: { type: 'directory', required: true }, read_only: { type: 'boolean', default: false } });
  expect([...files[manifest.icon]!.slice(1, 4)]).toEqual([...Buffer.from('PNG')]);

  // As an app does it: unpack, fill in the answers, start.
  const home = path.join(dir, 'installed');
  await rm(home, { recursive: true, force: true });
  for (const [name, bytes] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(home, name)), { recursive: true });
    await writeFile(path.join(home, name), bytes);
  }
  const { command, args, env } = manifest.server.mcp_config;
  const fill = (text: string, readOnly: boolean) => text.replace('${__dirname}', home).replace('${user_config.library}', path.join(dir, 'library')).replace('${user_config.read_only}', String(readOnly));
  expect(args[0]).toBe(`\${__dirname}/${manifest.server.entry_point}`);
  for (const readOnly of [false, true]) {
    const client = await run(command, args.map((a) => fill(a, readOnly)), Object.fromEntries(Object.entries(env).map(([k, v]) => [k, fill(v, readOnly)])));
    try {
      const names = (await client.listTools()).tools.map((t) => t.name).sort();
      if (readOnly) expect(names).not.toContain('save_knowledge');
      // What the app shows before you install it is what you get.
      else expect(names).toEqual(manifest.tools.map((t) => t.name).sort());
    } finally {
      await client.close();
    }
  }
});

it('brings the licences of everything in it, and nothing it does not need', () => {
  expect(Object.keys(files).sort()).toEqual(['LICENSE', 'THIRD-PARTY-NOTICES.txt', 'icon.png', 'manifest.json', 'server/index.mjs']);
  const notices = strFromU8(files['THIRD-PARTY-NOTICES.txt']!);
  for (const name of ['@modelcontextprotocol/sdk@', 'zod@', 'minisearch@']) expect(notices).toContain(name);
  // No path of the machine that built it.
  expect(strFromU8(files['server/index.mjs']!)).not.toMatch(/\/Users\/|\/home\//);
});
