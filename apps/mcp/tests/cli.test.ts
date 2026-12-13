import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCli, UsageError } from '../src/cli';
import { DEFAULT_MAX_LIBRARY_BYTES } from '../src/library';
import { VERSION } from '../src/version';
import { EVENT_CONV, fixtureSnapshot, tempFolder, writeLibrary } from './fixture';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('parseCli', () => {
  it('reads the folder from --library or YAPSHELF_LIBRARY', () => {
    expect(parseCli(['--library', '/x'], {})).toEqual({ kind: 'run', options: { library: '/x', readOnly: false, maxLibraryBytes: DEFAULT_MAX_LIBRARY_BYTES } });
    expect(parseCli([], { YAPSHELF_LIBRARY: '/env' })).toMatchObject({ options: { library: '/env' } });
    expect(parseCli(['--library', '/x', '--read-only', '--max-library-mb', '50'], {})).toMatchObject({ options: { readOnly: true, maxLibraryBytes: 50 * 1024 * 1024 } });
    expect(parseCli([], { YAPSHELF_READ_ONLY: '1' })).toMatchObject({ options: { readOnly: true } });
    expect(parseCli(['-h'], {})).toEqual({ kind: 'help' });
    expect(parseCli(['--version'], {})).toEqual({ kind: 'version' });
  });

  it('rejects unknown flags and bad numbers', () => {
    expect(() => parseCli(['--port', '80'], {})).toThrow(UsageError);
    expect(() => parseCli(['--max-library-mb', 'lots'], {})).toThrow(/megabytes/);
    expect(() => parseCli(['stray'], {})).toThrow(UsageError);
  });

  it('keeps the version in step with package.json', () => {
    expect(VERSION).toBe((JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string }).version);
  });
});

describe('built CLI over stdio', () => {
  let dir: string;
  let cleanup: () => Promise<void>;
  const entry = path.join(root, 'dist', 'index.js');

  beforeAll(async () => {
    // Build exactly what ships, so this test covers the bundle, its shebang and its externals.
    const pkgDir = path.join(root, 'node_modules', 'rolldown');
    const bin = (JSON.parse(readFileSync(path.join(pkgDir, 'package.json'), 'utf8')) as { bin: Record<string, string> }).bin.rolldown!;
    execFileSync(process.execPath, [path.join(pkgDir, bin), '-c', 'rolldown.config.ts'], { cwd: root, stdio: 'pipe' });
    ({ dir, cleanup } = await tempFolder());
    await writeLibrary(dir, fixtureSnapshot());
  }, 60_000);
  afterAll(() => cleanup());

  async function connectCli(args: string[]): Promise<{ client: Client; stderr: () => string }> {
    const transport = new StdioClientTransport({ command: process.execPath, args: [entry, ...args], stderr: 'pipe' });
    let err = '';
    transport.stderr?.on('data', (d: Buffer) => (err += d.toString()));
    const client = new Client({ name: 'cli-test', version: '1.0.0' });
    await client.connect(transport);
    return { client, stderr: () => err };
  }

  it('starts with a shebang and lists tools, then answers a search', async () => {
    expect(readFileSync(entry, 'utf8').startsWith('#!/usr/bin/env node\n')).toBe(true);
    const { client, stderr } = await connectCli(['--library', dir]);
    try {
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name)).toEqual(expect.arrayContaining(['search_conversations', 'save_knowledge', 'get_project_context']));
      expect(tools).toHaveLength(10);
      const res = (await client.callTool({ name: 'search_conversations', arguments: { query: 'zanzibar' } })) as CallToolResult;
      expect(res.content[0]).toMatchObject({ type: 'text' });
      expect(JSON.stringify(res.content)).toContain(EVENT_CONV);
      expect(stderr()).toContain('over stdio');
    } finally {
      await client.close();
    }
  });

  it('offers only read tools with --read-only', async () => {
    const { client } = await connectCli(['--library', dir, '--read-only']);
    try {
      expect((await client.listTools()).tools).toHaveLength(6);
    } finally {
      await client.close();
    }
  });

  it('exits with a clear message for a missing folder', () => {
    let message = '';
    try {
      execFileSync(process.execPath, [entry, '--library', path.join(dir, 'missing')], { stdio: 'pipe' });
    } catch (error) {
      message = String((error as { stderr: Buffer }).stderr);
    }
    expect(message).toMatch(/does not exist\. Open YapShelf → Settings → Folder sync for AI apps \(MCP\)/);
  });
});
