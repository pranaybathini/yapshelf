import Dexie from 'dexie';
import { Repository, YapShelfDB } from '../../src/db';
import { exportAllZip } from '../../src/export';
import { importFromBytes, makeBackup } from '../../src/import/files';
import { parseChatGptExport } from '../../src/import/chatgpt';
import { parseClaudeExport } from '../../src/import/claude';
import type { Conversation } from '../../src/schema';
import { chatgptExport, claudeExport } from '../fixtures/data';

const chatgpt = parseChatGptExport(chatgptExport, 1).conversations;
const claude = parseClaudeExport(claudeExport, 1).conversations;
const conv = chatgpt[0]!;
const assistantMsg = conv.messages.find((m) => m.role === 'assistant')!;

let n = 0;
function freshRepo(): Repository {
  let t = 1_000;
  return new Repository(new YapShelfDB(`v2-${Date.now()}-${n++}`), () => (t += 10));
}

describe('migration from version 1', () => {
  it('keeps every Threadkeep v1 conversation and adds the new tables', async () => {
    const name = `migrate-${n++}`;
    // Write data exactly as Threadkeep 1.0 did.
    const v1 = new Dexie(name);
    v1.version(1).stores({ conversations: 'id, provider, kind, savedAt, updatedAt' });
    await v1.table('conversations').bulkPut([...chatgpt, ...claude]);
    v1.close();

    const db = new YapShelfDB(name);
    const repo = new Repository(db);
    expect(await repo.count()).toBe(4);
    expect(await repo.get(conv.id)).toEqual(conv);
    expect(db.verno).toBe(5);
    // New tables work straight away.
    const p = await repo.createProject({ name: 'Rust' });
    expect(await repo.assign(p.id, [conv.id])).toBe(1);
    expect(await repo.conversationIdsFor(p.id)).toEqual([conv.id]);
  });
});

describe('projects', () => {
  it('creates, renames, archives, counts and deletes safely', async () => {
    const repo = freshRepo();
    await repo.save([...chatgpt, ...claude]);
    const p = await repo.createProject({ name: '  Launch  ', description: 'Ship it' });
    expect(p.name).toBe('Launch');
    await repo.assign(p.id, [conv.id, claude[0]!.id, 'chatgpt:missing']);
    expect((await repo.projectCounts()).get(p.id)).toBe(2);
    expect(await repo.projectIdsFor(conv.id)).toEqual([p.id]);

    const renamed = await repo.updateProject(p.id, { name: 'Launch v2' });
    expect(renamed.name).toBe('Launch v2');
    await expect(repo.updateProject(p.id, { name: ' ' })).rejects.toThrow(/Name the project/);

    await repo.setArchived(p.id, true);
    expect(await repo.listProjects()).toHaveLength(0);
    expect(await repo.listProjects({ includeArchived: true })).toHaveLength(1);

    const { item } = await repo.createItem({ type: 'note', content: 'Remember the changelog', projectId: p.id });
    await repo.deleteProject(p.id);
    expect(await repo.count()).toBe(4); // conversations are never deleted with a project
    expect(await repo.getProject(p.id)).toBeUndefined();
    expect((await repo.getItem(item.id))!.projectId).toBeUndefined(); // knowledge kept, detached
    expect(await repo.projectIdsFor(conv.id)).toEqual([]);
  });

  it('keeps every revision of project memory', async () => {
    const repo = freshRepo();
    const p = await repo.createProject({ name: 'Memory', memory: 'First' });
    await repo.setProjectMemory(p.id, 'Second', 'mcp', 'Added by an AI client');
    const revs = await repo.memoryRevisions(p.id);
    expect(revs.map((r) => r.content)).toEqual(['Second', 'First']);
    expect(revs[0]!.author).toBe('mcp');
    expect((await repo.getProject(p.id))!.memory).toBe('Second');
  });
});

describe('highlights and knowledge', () => {
  it('highlights a passage and avoids duplicates', async () => {
    const repo = freshRepo();
    await repo.save([conv]);
    const passage = assistantMsg.content.slice(0, 40);
    const a = await repo.highlight({ conversationId: conv.id, messageId: assistantMsg.id, type: 'decision', passage });
    expect(a.duplicate).toBe(false);
    expect(a.item.origin).toBe('highlight');
    expect(a.item.review).toBe('approved');
    expect(a.item.anchor).toMatchObject({ scope: 'passage', messageId: assistantMsg.id, quote: passage.trim(), sourceStatus: 'ok' });
    const b = await repo.highlight({ conversationId: conv.id, messageId: assistantMsg.id, type: 'decision', passage });
    expect(b.duplicate).toBe(true);
    expect(b.item.id).toBe(a.item.id);
    await expect(repo.highlight({ conversationId: conv.id, messageId: 'nope', type: 'idea' })).rejects.toThrow(/no longer/);
  });

  it('machine-made items wait for review', async () => {
    const repo = freshRepo();
    const { item } = await repo.createItem({ type: 'learning', content: 'Lifetimes are inferred', origin: 'extractor' });
    expect(item.review).toBe('suggested');
    expect((await repo.updateItem(item.id, { review: 'approved' })).review).toBe('approved');
  });

  it('keeps highlights through re-saves and re-imports, re-pointing by quote', async () => {
    const repo = freshRepo();
    await repo.save([conv]);
    const passage = assistantMsg.content.slice(0, 30);
    const { item } = await repo.highlight({ conversationId: conv.id, messageId: assistantMsg.id, type: 'idea', passage });

    // The provider re-ids every message (as an export does) and adds a reply.
    const reIded: Conversation = {
      ...conv,
      updatedAt: (conv.updatedAt ?? 0) + 5_000,
      messages: [...conv.messages.map((m) => ({ ...m, id: `new-${m.id}` })), { id: 'extra', role: 'user', content: 'Thanks!' }],
    };
    await repo.save([reIded]);
    const moved = (await repo.getItem(item.id))!;
    expect(moved.anchor!.messageId).toBe(`new-${assistantMsg.id}`);
    expect(moved.anchor!.sourceStatus).toBe('ok');

    // The passage disappears entirely: the item is kept and marked unavailable.
    const rewritten: Conversation = {
      ...reIded,
      updatedAt: reIded.updatedAt! + 5_000,
      messages: reIded.messages.map((m) => ({ ...m, content: `rewritten ${m.id}` })),
    };
    await repo.save([rewritten]);
    const lost = (await repo.getItem(item.id))!;
    expect(lost.anchor!.sourceStatus).toBe('unavailable');
    expect(lost.anchor!.quote).toBe(passage.trim());
  });

  it('keeps knowledge when its conversation is deleted', async () => {
    const repo = freshRepo();
    await repo.save([conv]);
    const p = await repo.createProject({ name: 'P' });
    await repo.assign(p.id, [conv.id]);
    const { item } = await repo.highlight({ conversationId: conv.id, messageId: assistantMsg.id, type: 'note' });
    await repo.delete([conv.id]);
    expect((await repo.getItem(item.id))!.anchor!.sourceStatus).toBe('unavailable');
    expect(await repo.conversationIdsFor(p.id)).toEqual([]);
  });

  it('records decision history without rewriting it', async () => {
    const repo = freshRepo();
    const a = (await repo.createItem({ type: 'decision', content: 'Use Postgres' })).item;
    const b = (await repo.createItem({ type: 'decision', content: 'Use SQLite locally' })).item;
    const c = (await repo.createItem({ type: 'decision', content: 'Use IndexedDB in the extension' })).item;
    const note = (await repo.createItem({ type: 'note', content: 'n' })).item;
    await repo.supersede(a.id, b.id);
    await expect(repo.supersede(a.id, c.id)).rejects.toThrow(/already been replaced/);
    await expect(repo.supersede(b.id, a.id)).rejects.toThrow(/already replaces|loop/);
    await expect(repo.supersede(note.id, c.id)).rejects.toThrow(/Only decisions/);
    await repo.supersede(b.id, c.id);
    expect((await repo.listItems({ type: 'decision' })).map((i) => i.id)).toEqual([c.id]);
    expect(await repo.listItems({ type: 'decision', includeSuperseded: true })).toHaveLength(3);
    // Deleting the middle decision joins the chain back up.
    await repo.deleteItem(b.id);
    expect((await repo.getItem(a.id))!.supersededBy).toBe(c.id);
    expect((await repo.getItem(c.id))!.supersedes).toBe(a.id);
  });

  it('logs activity', async () => {
    const repo = freshRepo();
    await repo.save([conv]);
    await repo.createProject({ name: 'Logged' });
    const log = await repo.recentActivity();
    expect(log.map((a) => a.kind)).toEqual(['project.created', 'conversation.saved']);
  });
});

describe('backup v2', () => {
  it('round-trips projects, highlights and memory through the export .zip', async () => {
    const repo = freshRepo();
    await repo.save([...chatgpt, ...claude]);
    const p = await repo.createProject({ name: 'Roundtrip', memory: 'We use Rust.' });
    await repo.assign(p.id, [conv.id]);
    const { item } = await repo.highlight({ conversationId: conv.id, messageId: assistantMsg.id, type: 'decision', projectId: p.id });

    const zip = exportAllZip(await repo.snapshot(), new Date('2026-12-01T00:00:00Z'));
    const result = importFromBytes(zip, 'yapshelf-export.zip');
    expect(result.kind).toBe('backup');
    expect(result.extras!.projects).toHaveLength(1);

    const target = freshRepo();
    await target.save(result.conversations, 'import');
    expect(await target.mergeExtras(result.extras!)).toEqual({ projects: 1, items: 1 });
    expect(await target.conversationIdsFor(p.id)).toEqual([conv.id]);
    expect((await target.getItem(item.id))!.anchor!.messageId).toBe(assistantMsg.id);
    expect((await target.memoryRevisions(p.id))[0]!.content).toBe('We use Rust.');
    // Importing the same backup again changes nothing.
    expect(await target.mergeExtras(result.extras!)).toEqual({ projects: 0, items: 0 });
  });

  it('still reads Threadkeep v1 backups', () => {
    const legacy = { format: 'threadkeep-backup', version: 1, exportedAt: 'x', conversations: chatgpt };
    const r = importFromBytes(new TextEncoder().encode(JSON.stringify(legacy)), 'threadkeep-backup.json');
    expect(r.conversations).toHaveLength(2);
    expect(r.extras).toBeUndefined();
  });

  it('drops invalid rows from a v2 backup and counts them', () => {
    const backup = makeBackup({ conversations: chatgpt, projects: [{ id: 'bad' } as never], projectConversations: [], items: [], memoryRevisions: [] });
    const r = importFromBytes(new TextEncoder().encode(JSON.stringify(backup)), 'b.json');
    expect(r.skipped).toBe(1);
    expect(r.extras!.projects).toEqual([]);
  });
});
