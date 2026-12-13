import { readdir, readFile, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { INBOX_FILE, INBOX_FORMAT, type InboxEntry } from '@yapshelf/core/inbox';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InboxWriter, MAX_PENDING_ENTRIES } from '../src/inbox';
import { resolveLibraryFolder } from '../src/paths';
import { tempFolder } from './fixture';

let dir: string;
let cleanup: () => Promise<void>;
let writer: InboxWriter;
beforeEach(async () => {
  ({ dir, cleanup } = await tempFolder());
  writer = new InboxWriter(await resolveLibraryFolder(dir));
});
afterEach(() => cleanup());

let n = 0;
const note = (content: string): InboxEntry => ({ id: `entry-${String(n++).padStart(6, '0')}`, at: 1, op: 'create_item', item: { type: 'note', content } });
const sameContent = (content: string) => (e: InboxEntry) => e.op === 'create_item' && e.item.content === content;
const readInbox = async () => JSON.parse(await readFile(path.join(dir, INBOX_FILE), 'utf8')) as { format: string; version: number; entries: InboxEntry[] };

describe('InboxWriter', () => {
  it('creates the inbox, appends, and reports twins as duplicates', async () => {
    const a = note('first');
    expect(await writer.append(new Set(), a, sameContent('first'))).toEqual({ status: 'queued', id: a.id });
    expect(await writer.append(new Set(), note('first'), sameContent('first'))).toEqual({ status: 'duplicate', id: a.id });
    await writer.append(new Set(), note('second'), sameContent('second'));
    const file = await readInbox();
    expect(file).toMatchObject({ format: INBOX_FORMAT, version: 1 });
    expect(file.entries.map((e) => (e.op === 'create_item' ? e.item.content : ''))).toEqual(['first', 'second']);
    // No temporary files are left behind.
    expect(await readdir(dir)).toEqual([INBOX_FILE]);
  });

  it('drops entries the extension has applied, and invalid ones', async () => {
    const a = note('applied one');
    await writer.append(new Set(), a, () => false);
    const file = await readInbox();
    await writeFile(path.join(dir, INBOX_FILE), JSON.stringify({ ...file, entries: [...file.entries, { id: 'junk-entry-1', op: 'explode' }] }));
    await writer.append(new Set([a.id]), note('next'), () => false);
    expect((await readInbox()).entries.map((e) => e.id)).not.toContain(a.id);
    expect((await readInbox()).entries).toHaveLength(1);
    expect(await writer.pending(new Set())).toHaveLength(1);
  });

  it('never overwrites an inbox it cannot read', async () => {
    const broken = '{"format":"yapshelf-inbox","entr';
    await writeFile(path.join(dir, INBOX_FILE), broken);
    await expect(writer.append(new Set(), note('x'), () => false)).rejects.toThrow(/damaged.*left as it is/);
    expect(await readFile(path.join(dir, INBOX_FILE), 'utf8')).toBe(broken);
    await writeFile(path.join(dir, INBOX_FILE), JSON.stringify({ format: 'other', entries: [] }));
    await expect(writer.append(new Set(), note('x'), () => false)).rejects.toThrow(/damaged/);
  });

  it('refuses to write through a link', async () => {
    const outside = await tempFolder();
    try {
      await writeFile(path.join(outside.dir, 'target.json'), '{}');
      await symlink(path.join(outside.dir, 'target.json'), path.join(dir, INBOX_FILE));
      await expect(writer.append(new Set(), note('x'), () => false)).rejects.toThrow(/is a link/);
      expect(await readFile(path.join(outside.dir, 'target.json'), 'utf8')).toBe('{}');
    } finally {
      await outside.cleanup();
    }
  });

  it('caps the number of waiting entries', async () => {
    const entries = Array.from({ length: MAX_PENDING_ENTRIES }, (_, i) => note(`n${i}`));
    await writeFile(path.join(dir, INBOX_FILE), JSON.stringify({ format: INBOX_FORMAT, version: 1, entries }));
    await expect(writer.append(new Set(), note('one more'), () => false)).rejects.toThrow(/already waiting for review/);
  });

  it('keeps every entry when many writes race', async () => {
    const other = new InboxWriter(await resolveLibraryFolder(dir));
    const all = Array.from({ length: 30 }, (_, i) => note(`race ${i}`));
    await Promise.all(all.map((e, i) => (i % 2 ? writer : other).append(new Set(), e, () => false)));
    expect((await readInbox()).entries.map((e) => e.id).sort()).toEqual(all.map((e) => e.id).sort());
  });

  it('refuses an entry that core would reject', async () => {
    const bad = { ...note('x'), id: 'bad id!' } as InboxEntry;
    await expect(writer.append(new Set(), bad, () => false)).rejects.toThrow(/not valid/);
  });
});
