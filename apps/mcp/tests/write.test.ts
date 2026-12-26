import 'fake-indexeddb/auto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Repository, YapShelfDB } from '@yapshelf/core/db';
import { applyInbox, INBOX_FILE, type InboxEntry } from '@yapshelf/core/inbox';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AUDIT_FILE } from '../src/paths';
import { call, connect, EVENT_CONV, EVENT_PROJECT, fixtureSnapshot, NOW, tempFolder, writeLibrary, type Connected } from './fixture';

let dir: string;
let cleanup: () => Promise<void>;
let s: Connected;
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
const auditLines = async (): Promise<Record<string, unknown>[]> =>
  (await readFile(path.join(dir, AUDIT_FILE), 'utf8'))
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l) as Record<string, unknown>);

describe('save_knowledge', () => {
  it('queues a suggestion in the inbox, with provenance, and says it awaits review', async () => {
    const r = await call(s.client, 'save_knowledge', {
      type: 'learning',
      title: 'WAL retention',
      content: 'Keep WAL segments long enough to cover the backup interval.',
      projectId: EVENT_PROJECT,
      conversationId: EVENT_CONV,
      messageId: 'evt-0001-m6',
      quote: 'Keep 30 days of WAL segments.',
      tags: ['postgres'],
    });
    expect(r.isError).toBe(false);
    expect(r.text).toMatch(/Saved for review: learning “WAL retention”/);
    expect(r.text).toMatch(/waiting for their review in YapShelf/);
    const [entry] = await inbox();
    expect(entry).toMatchObject({
      op: 'create_item',
      at: NOW,
      client: 'test-client',
      item: { type: 'learning', title: 'WAL retention', projectId: EVENT_PROJECT, conversationId: EVENT_CONV, tags: ['postgres'] },
    });
    expect(entry!.op === 'create_item' && entry!.item).toMatchObject({
      content: 'Keep WAL segments long enough to cover the backup interval.',
      messageId: 'evt-0001-m6',
      passage: 'Keep 30 days of WAL segments.',
    });
  });

  it('files under a project given by name, and says which one', async () => {
    const name = fixtureSnapshot().projects.find((p) => p.id === EVENT_PROJECT)!.name;
    const r = await call(s.client, 'create_note', { content: 'Filed by name', projectId: name.toLowerCase() });
    expect(r.isError).toBe(false);
    expect(r.text).toContain(`in project “${name}”`);
    expect((await inbox())[0]).toMatchObject({ item: { projectId: EVENT_PROJECT } });
    expect(await call(s.client, 'create_note', { content: 'Nowhere', projectId: 'Nowhere' })).toMatchObject({ isError: true });
  });

  it('reports a second identical save as already saved, against the inbox and the library', async () => {
    await call(s.client, 'create_note', { content: 'Remember to rotate keys.' });
    const again = await call(s.client, 'create_note', { content: '  Remember to rotate keys.  ' });
    expect(again.text).toMatch(/^Already saved: .*already waiting for the user's review/);
    expect(await inbox()).toHaveLength(1);
    const inLibrary = await call(s.client, 'save_knowledge', { type: 'solution', content: 'Archive WAL segments to object storage; restore with recovery_target_time.', conversationId: EVENT_CONV });
    expect(inLibrary.text).toMatch(/^Already saved: .*item `sol-00000001` \(approved\)/);
    // A rejected item with the same content does not block a new suggestion, as in core.
    expect((await call(s.client, 'save_knowledge', { type: 'idea', content: 'Use MongoDB' })).text).toMatch(/^Saved for review/);
  });

  it('validates references and quotes against the library', async () => {
    const bad = [
      [{ type: 'note', content: 'x', projectId: 'proj-missing-01' }, /No project matches/],
      [{ type: 'note', content: 'x', conversationId: 'claude:missing' }, /no saved conversation/],
      [{ type: 'note', content: 'x', messageId: 'evt-0001-m1' }, /needs conversationId/],
      [{ type: 'note', content: 'x', conversationId: EVENT_CONV, messageId: 'nope' }, /no message/],
      [{ type: 'note', content: 'x', conversationId: EVENT_CONV, messageId: 'evt-0001-m1', quote: 'not in there' }, /quote does not appear/],
      [{ type: 'note', content: 'x'.repeat(19_990), conversationId: EVENT_CONV, quote: 'Use WAL archiving' }, /not valid/],
    ] as const;
    for (const [args, message] of bad) {
      const r = await call(s.client, 'save_knowledge', args);
      expect(r.isError, JSON.stringify(args).slice(0, 80)).toBe(true);
      expect(r.text).toMatch(message);
    }
    await expect(readFile(path.join(dir, INBOX_FILE))).rejects.toThrow();
    expect((await auditLines()).every((l) => l.outcome === 'refused')).toBe(true);
  });

  it('refuses to save when the inbox is damaged, and leaves it untouched', async () => {
    await writeFile(path.join(dir, INBOX_FILE), 'not json');
    const r = await call(s.client, 'create_note', { content: 'hello' });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/damaged.*nothing was saved/);
    expect(await readFile(path.join(dir, INBOX_FILE), 'utf8')).toBe('not json');
  });
});

describe('create_project', () => {
  it('queues a project and dedupes by name', async () => {
    expect((await call(s.client, 'create_project', { name: 'Billing v2', description: 'Rewrite' })).text).toMatch(/^Saved: project “Billing v2” will be created the next time YapShelf syncs/);
    expect((await call(s.client, 'create_project', { name: 'billing V2' })).text).toMatch(/already waiting/);
    expect((await call(s.client, 'create_project', { name: 'EVENT STORE' })).text).toMatch(/already exists: Event store \(`proj-event-0001`\)/);
    expect(await inbox()).toMatchObject([{ op: 'create_project', project: { name: 'Billing v2', description: 'Rewrite' } }]);
  });
});

describe('update_knowledge', () => {
  it('only changes items saved through MCP, and only the status once approved', async () => {
    expect((await call(s.client, 'update_knowledge', { itemId: 'q-open-00001', status: 'done' })).text).toMatch(/not saved through MCP/);
    expect((await call(s.client, 'update_knowledge', { itemId: 'mcp-rej-0001', content: 'x' })).text).toMatch(/rejected/);
    expect((await call(s.client, 'update_knowledge', { itemId: 'mcp-app-0001', content: 'Changed' })).text).toMatch(/only its status/);
    expect((await call(s.client, 'update_knowledge', { itemId: 'mcp-app-0001', status: 'open' })).text).toMatch(/Nothing to change/);
    expect((await call(s.client, 'update_knowledge', { itemId: 'missing-item-1', status: 'done' })).text).toMatch(/no item/);
    expect((await call(s.client, 'update_knowledge', { itemId: 'mcp-app-0001', status: 'done' })).text).toMatch(/^Change saved: `mcp-app-0001` will be updated \(status\)/);
    expect((await call(s.client, 'update_knowledge', { itemId: 'mcp-sug-0001', content: 'Write and test the restore runbook', tags: ['ops'] })).text).toMatch(
      /updated \(content, tags\)/,
    );
    expect((await call(s.client, 'update_knowledge', { itemId: 'mcp-sug-0001', content: 'Write and test the restore runbook', tags: ['ops'] })).text).toMatch(
      /already waiting/,
    );
    expect(await inbox()).toMatchObject([
      { op: 'update_item', itemId: 'mcp-app-0001', patch: { status: 'done' } },
      { op: 'update_item', itemId: 'mcp-sug-0001', patch: { content: 'Write and test the restore runbook', tags: ['ops'] } },
    ]);
  });
});

describe('audit log', () => {
  it('leaves out a project name that matches nothing, since it is not an id', async () => {
    expect(await call(s.client, 'create_note', { content: 'x', projectId: 'SECRET PLAN' })).toMatchObject({ isError: true });
    expect(await auditLines()).toMatchObject([{ tool: 'create_note', outcome: 'refused' }]);
    expect(await readFile(path.join(dir, AUDIT_FILE), 'utf8')).not.toContain('SECRET');
  });

  it('records every write with ids and outcome, never content', async () => {
    await call(s.client, 'save_knowledge', { type: 'idea', content: 'SECRET IDEA TEXT', projectId: EVENT_PROJECT });
    await call(s.client, 'save_knowledge', { type: 'idea', content: 'SECRET IDEA TEXT', projectId: EVENT_PROJECT });
    await call(s.client, 'update_knowledge', { itemId: 'q-open-00001', status: 'done' });
    const raw = await readFile(path.join(dir, AUDIT_FILE), 'utf8');
    expect(raw).not.toContain('SECRET');
    const lines = await auditLines();
    expect(lines.map((l) => [l.tool, l.outcome])).toEqual([
      ['save_knowledge', 'queued'],
      ['save_knowledge', 'duplicate'],
      ['update_knowledge', 'refused'],
    ]);
    expect(lines[0]).toMatchObject({ at: new Date(NOW).toISOString(), projectId: EVENT_PROJECT, client: 'test-client' });
    expect(lines[0]!.entryId).toMatch(/^mcp-/);
  });
});

describe('end to end with the extension side', () => {
  it('writes entries that core applyInbox accepts as suggestions, then drops them once applied', async () => {
    // Build the library the way the extension does: from a Repository snapshot.
    const repo = new Repository(new YapShelfDB(`mcp-e2e-${Date.now()}`), () => NOW);
    const snap = fixtureSnapshot();
    await repo.save(snap.conversations);
    await repo.mergeExtras(snap);
    await writeLibrary(dir, await repo.snapshot());

    await call(s.client, 'save_knowledge', { type: 'decision', content: 'Use logical replication for the read replica.', projectId: EVENT_PROJECT, conversationId: EVENT_CONV, messageId: 'evt-0001-m2', quote: 'Postgres fits' });
    await call(s.client, 'create_note', { content: 'Check restore time monthly.', title: 'Restore drills' });
    await call(s.client, 'create_project', { name: 'Read replicas' });
    await call(s.client, 'update_knowledge', { itemId: 'mcp-sug-0001', status: 'done' });
    const entries = await inbox();
    expect(entries).toHaveLength(4);

    const raw = JSON.parse(await readFile(path.join(dir, INBOX_FILE), 'utf8')) as unknown;
    const result = await applyInbox(repo, raw, new Set());
    expect(result.rejected).toEqual([]);
    expect(result.applied.sort()).toEqual(entries.map((e) => e.id).sort());
    const items = await repo.listItems();
    const decision = items.find((i) => i.content.startsWith('Use logical replication'))!;
    expect(decision).toMatchObject({ origin: 'mcp', review: 'suggested', projectId: EVENT_PROJECT, conversationId: EVENT_CONV, extractor: { kind: 'mcp', name: 'test-client' } });
    expect(items.find((i) => i.title === 'Restore drills')).toMatchObject({ type: 'note', review: 'suggested' });
    expect((await repo.listProjects()).map((p) => p.name)).toContain('Read replicas');
    expect((await repo.getItem('mcp-sug-0001'))!.status).toBe('done');

    // The extension writes the library again, listing what it applied: the server drops those entries.
    await writeLibrary(dir, await repo.snapshot(), result.applied);
    const again = await call(s.client, 'save_knowledge', { type: 'decision', content: 'Use logical replication for the read replica.', projectId: EVENT_PROJECT, conversationId: EVENT_CONV, messageId: 'evt-0001-m2', quote: 'Postgres fits' });
    expect(again.text).toMatch(/^Already saved: .*waiting for the user's review/);
    const fresh = await call(s.client, 'create_note', { content: 'A new note after sync.' });
    expect(fresh.text).toMatch(/^Saved for review/);
    expect((await inbox()).map((e) => e.op === 'create_item' && e.item.content)).toEqual(['A new note after sync.']);
  });
});
