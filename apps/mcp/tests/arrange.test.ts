import 'fake-indexeddb/auto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { undoChange } from '@yapshelf/core/ai-changes';
import { Repository, YapShelfDB } from '@yapshelf/core/db';
import { applyInbox, INBOX_FILE, type ApplyResult, type InboxEntry } from '@yapshelf/core/inbox';
import { linksIn } from '@yapshelf/core/notes';
import { sketchArrows, sketchLinks } from '@yapshelf/core/sketches';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AUDIT_FILE } from '../src/paths';
import { ARCHIVE_CONV, BILLING_CONV, call, connect, EVENT_CONV, EVENT_PROJECT, EVIL_CONV, fixtureSnapshot, tempFolder, writeLibrary, type Connected } from './fixture';

let dir: string;
let cleanup: () => Promise<void>;
let s: Connected;
let n = 0;
beforeEach(async () => {
  ({ dir, cleanup } = await tempFolder());
  await writeLibrary(dir, fixtureSnapshot());
  s = await connect(dir);
});
afterEach(async () => {
  await s.close();
  await cleanup();
});

const inbox = async (): Promise<InboxEntry[]> => (JSON.parse(await readFile(path.join(dir, INBOX_FILE), 'utf8')) as { entries: InboxEntry[] }).entries;
const nothingWritten = () => expect(readFile(path.join(dir, INBOX_FILE))).rejects.toThrow();

/** What YapShelf does with the inbox the next time it looks: apply it, and write the library for the server to read. */
async function yapshelfSyncs(): Promise<{ repo: Repository; result: ApplyResult }> {
  const repo = new Repository(new YapShelfDB(`arrange-${n++}`));
  const before = fixtureSnapshot();
  await repo.save(before.conversations);
  await repo.mergeExtras(before);
  const result = await applyInbox(repo, JSON.parse(await readFile(path.join(dir, INBOX_FILE), 'utf8')), new Set());
  expect(result.rejected).toEqual([]);
  await writeLibrary(dir, await repo.snapshot(), result.applied);
  return { repo, result };
}

describe('link_items', () => {
  it('links two chats, which the server then shows as connected, and the user can undo', async () => {
    const asked = await call(s.client, 'link_items', { from: EVENT_CONV, to: ARCHIVE_CONV });
    expect(asked).toMatchObject({ isError: false, text: expect.stringMatching(/^Asked: link “Picking a database for the event store” and “Archiving Postgres segments”.*Connections in YapShelf, where the user can undo it/) });
    const { repo, result } = await yapshelfSyncs();
    expect((await call(s.client, 'get_connections', { id: ARCHIVE_CONV })).text).toMatch(/Picking a database for the event store”, linked with this by the user/);
    expect(result.changes).toMatchObject([{ client: 'test-client', text: 'Linked “Picking a database for the event store” and “Archiving Postgres segments”' }]);
    await undoChange(repo, result.changes[0]!);
    expect((await repo.getMeta(ARCHIVE_CONV))?.links ?? []).toEqual([]);
  });

  it('links a note with a chat by a last line in the note', async () => {
    await call(s.client, 'link_items', { from: ARCHIVE_CONV, to: 'own-note-001' });
    const { repo } = await yapshelfSyncs();
    const note = (await repo.getItem('own-note-001'))!;
    expect(note.content).toMatch(/THE LAST LINE\n\nRelated: \[Archiving Postgres segments\]/);
    expect(linksIn(note.content).map((l) => l.id)).toEqual([EVENT_CONV, 'sketch-0001', ARCHIVE_CONV]);
  });

  it('says so when they are linked already, or are not', async () => {
    expect((await call(s.client, 'link_items', { from: BILLING_CONV, to: EVENT_CONV })).text).toMatch(/are linked already. Nothing was changed/);
    expect((await call(s.client, 'link_items', { from: 'own-note-001', to: 'sketch-0001' })).text).toMatch(/are linked already/);
    expect((await call(s.client, 'link_items', { from: ARCHIVE_CONV, to: EVENT_CONV, remove: true })).text).toMatch(/are not linked. Nothing was changed/);
    await nothingWritten();
    await call(s.client, 'link_items', { from: BILLING_CONV, to: EVENT_CONV, remove: true });
    const { repo } = await yapshelfSyncs();
    expect((await repo.getMeta(EVENT_CONV))?.links ?? []).toEqual([]);
  });

  it('asks once, whichever way round it is said', async () => {
    await call(s.client, 'link_items', { from: EVENT_CONV, to: ARCHIVE_CONV });
    expect((await call(s.client, 'link_items', { from: ARCHIVE_CONV, to: EVENT_CONV })).text).toMatch(/^Already asked/);
    expect(await inbox()).toHaveLength(1);
  });

  it('refuses what cannot be linked, in words that say what to do', async () => {
    for (const [args, message] of [
      [{ from: EVENT_CONV, to: 'claude:missing' }, /nothing with id `claude:missing`/],
      [{ from: EVENT_CONV, to: EVENT_CONV }, /the same thing/],
      [{ from: EVENT_CONV, to: 'sketch-0001' }, /diagram is linked from a note/],
      [{ from: EVENT_CONV, to: 'sol-00000001' }, /not a note of the user/],
    ] as const) {
      const r = await call(s.client, 'link_items', args);
      expect(r.isError, JSON.stringify(args)).toBe(true);
      expect(r.text).toMatch(message);
    }
    await nothingWritten();
  });
});

describe('organize_chats', () => {
  it('tags, groups, stars and files several chats in one step', async () => {
    const r = await call(s.client, 'organize_chats', { conversationIds: [EVENT_CONV, ARCHIVE_CONV], addTags: ['postgres'], group: 'Storage', star: true, project: 'event store' });
    expect(r.text).toMatch(/^Asked for 2 conversations: tag “postgres”; put in the group “Storage”; star; file in the project “Event store”/);
    const { repo } = await yapshelfSyncs();
    expect(await repo.getMeta(ARCHIVE_CONV)).toMatchObject({ tags: ['Databases', 'postgres'], group: 'Storage', favoritedAt: expect.any(Number) });
    expect(await repo.conversationIdsFor(EVENT_PROJECT)).toContain(ARCHIVE_CONV);
  });

  it('takes chats out of a group, a tag and a project', async () => {
    await call(s.client, 'organize_chats', { conversationIds: [EVIL_CONV], group: '', removeFromProject: EVENT_PROJECT });
    await call(s.client, 'organize_chats', { conversationIds: [EVENT_CONV], removeTags: ['Databases'] });
    const { repo } = await yapshelfSyncs();
    expect((await repo.getMeta(EVIL_CONV))?.group).toBeUndefined();
    expect(await repo.conversationIdsFor(EVENT_PROJECT)).toEqual([EVENT_CONV]);
    expect((await repo.getMeta(EVENT_CONV))?.tags ?? []).toEqual([]);
  });

  it('files chats in a project that was asked for a moment ago', async () => {
    await call(s.client, 'create_project', { name: 'Reliability' });
    const r = await call(s.client, 'organize_chats', { conversationIds: [BILLING_CONV], project: 'reliability' });
    expect(r).toMatchObject({ isError: false, text: expect.stringMatching(/file in the project “Reliability”/) });
    const { repo } = await yapshelfSyncs();
    const made = (await repo.listProjects()).find((p) => p.name === 'Reliability')!;
    expect(await repo.conversationIdsFor(made.id)).toEqual([BILLING_CONV]);
  });

  it('changes nothing when a chat or the project is not there, or nothing was asked', async () => {
    for (const [args, message] of [
      [{ conversationIds: [EVENT_CONV, 'claude:missing'], addTags: ['x'] }, /no saved conversation `claude:missing`. Nothing was changed/],
      [{ conversationIds: [EVENT_CONV], project: 'Nowhere' }, /No project matches/],
      [{ conversationIds: [EVENT_CONV] }, /Say what to do with them/],
    ] as const) {
      const r = await call(s.client, 'organize_chats', args);
      expect(r.isError).toBe(true);
      expect(r.text).toMatch(message);
    }
    await nothingWritten();
  });
});

describe('save_prompt and create_diagram', () => {
  it('adds a prompt once', async () => {
    const prompt = { title: 'Review a change', body: 'Review {{code}} for mistakes.' };
    expect((await call(s.client, 'save_prompt', prompt)).text).toMatch(/^Asked: add the prompt “Review a change”/);
    const { repo } = await yapshelfSyncs();
    expect(await repo.listPrompts()).toMatchObject([prompt]);
    expect((await call(s.client, 'save_prompt', { ...prompt, title: 'Other' })).text).toMatch(/in the library already, as “Review a change”/);
  });

  it('draws boxes and arrows, with a box that leads to a chat', async () => {
    const r = await call(s.client, 'create_diagram', {
      title: 'Backups',
      boxes: [{ id: 'db', text: 'Postgres', colour: 'blue', link: EVENT_CONV }, { id: 'wal', text: 'WAL archive' }],
      arrows: [{ from: 'db', to: 'wal', label: 'segments' }],
    });
    expect(r.text).toMatch(/^Asked: draw “Backups” with 2 boxes and 1 arrow/);
    const { repo } = await yapshelfSyncs();
    const drawn = (await repo.listSketches()).find((d) => d.title === 'Backups')!;
    expect(sketchArrows(drawn.scene)).toEqual([{ from: 'Postgres', to: 'WAL archive', label: 'segments' }]);
    expect(sketchLinks(drawn.scene)).toEqual([{ kind: 'conversations', id: EVENT_CONV }]);
    expect((await call(s.client, 'get_connections', { id: EVENT_CONV })).text).toMatch(/Diagram “Backups”/);
  });

  it('refuses an arrow to a box that is not there', async () => {
    const r = await call(s.client, 'create_diagram', { title: 'x', boxes: [{ id: 'a', text: 'A' }], arrows: [{ from: 'a', to: 'b' }] });
    expect(r).toMatchObject({ isError: true, text: expect.stringMatching(/An arrow goes to a box that is not there/) });
    await nothingWritten();
  });
});

it('writes down what was tried, without titles, tags or text', async () => {
  await call(s.client, 'organize_chats', { conversationIds: [EVENT_CONV], addTags: ['private-tag'] });
  await call(s.client, 'save_prompt', { title: 'Secret title', body: 'Secret body' });
  await call(s.client, 'link_items', { from: EVENT_CONV, to: 'claude:missing' });
  const log = await readFile(path.join(dir, AUDIT_FILE), 'utf8');
  expect(log.trim().split('\n').map((l) => (JSON.parse(l) as { tool: string; outcome: string }).outcome)).toEqual(['queued', 'queued', 'refused']);
  expect(log).not.toMatch(/private-tag|Secret/);
});
