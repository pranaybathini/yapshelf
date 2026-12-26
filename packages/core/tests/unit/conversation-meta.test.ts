import Dexie from 'dexie';
import { Repository, YapShelfDB } from '../../src/db';
import { importFromBytes, makeBackup } from '../../src/import/files';
import { parseChatGptExport } from '../../src/import/chatgpt';
import { parseClaudeExport } from '../../src/import/claude';
import { normalizeTags } from '../../src/model';
import { chatgptExport, claudeExport } from '../fixtures/data';

const chatgpt = parseChatGptExport(chatgptExport, 1).conversations;
const claude = parseClaudeExport(claudeExport, 1).conversations;
const [a, b] = [chatgpt[0]!, claude[0]!];

let n = 0;
async function freshRepo(start = 1_000): Promise<Repository> {
  let t = start;
  const repo = new Repository(new YapShelfDB(`meta-${Date.now()}-${n++}`), () => (t += 10));
  await repo.save([a, b]);
  return repo;
}

describe('migration from version 2', () => {
  it('keeps projects and conversations and adds the empty meta table', async () => {
    const name = `meta-migrate-${n++}`;
    const v2 = new Dexie(name);
    v2.version(1).stores({ conversations: 'id, provider, kind, savedAt, updatedAt' });
    v2.version(2).stores({
      conversations: 'id, provider, kind, savedAt, updatedAt',
      projects: 'id, updatedAt',
      projectConversations: '[projectId+conversationId], projectId, conversationId',
      items: 'id, projectId, conversationId, type, review, updatedAt, contentHash, supersededBy',
      memoryRevisions: 'id, projectId, createdAt',
      activity: 'id, at, projectId',
    });
    await v2.table('conversations').bulkPut([a, b]);
    await v2.table('projects').put({ id: 'project-one', name: 'Old project', createdAt: 1, updatedAt: 1 });
    v2.close();

    const db = new YapShelfDB(name);
    const repo = new Repository(db);
    expect(await repo.count()).toBe(2);
    expect(db.verno).toBe(9);
    expect((await repo.listProjects()).map((p) => p.name)).toEqual(['Old project']);
    expect(await repo.allMeta()).toEqual([]);
    await repo.setFavorite([a.id], true);
    expect(await repo.allMeta()).toHaveLength(1);
  });
});

describe('what you keep about a conversation', () => {
  it('stars and archives, and drops the row when nothing is left', async () => {
    const repo = await freshRepo();
    await repo.setFavorite([a.id], true);
    await repo.archiveConversations([a.id], true);
    expect(await repo.getMeta(a.id)).toMatchObject({ favoritedAt: expect.any(Number), archivedAt: expect.any(Number) });
    await repo.setFavorite([a.id], false);
    await repo.archiveConversations([a.id], false);
    expect(await repo.getMeta(a.id)).toBeUndefined();
  });

  it('adds, de-duplicates, renames and removes tags, for many conversations at once', async () => {
    const repo = await freshRepo();
    expect(await repo.addTags([a.id, b.id], ['Kafka', '#kafka', ' kafka ', 'Rust'])).toBe(2);
    expect((await repo.getMeta(a.id))!.tags).toEqual(['Kafka', 'Rust']);
    expect(await repo.tagCounts()).toEqual([
      { tag: 'Kafka', count: 2 },
      { tag: 'Rust', count: 2 },
    ]);
    await repo.removeTag([b.id], 'rust');
    await repo.renameTag('kafka', 'Streaming');
    expect((await repo.getMeta(a.id))!.tags).toEqual(['Streaming', 'Rust']);
    expect((await repo.getMeta(b.id))!.tags).toEqual(['Streaming']);
  });

  it('keeps a private note and clears it when emptied', async () => {
    const repo = await freshRepo();
    await repo.setNote(a.id, 'Revisit before the launch.');
    expect((await repo.getMeta(a.id))!.note).toBe('Revisit before the launch.');
    await repo.setNote(a.id, '   ');
    expect(await repo.getMeta(a.id)).toBeUndefined();
  });

  it('toggles bookmarks on messages', async () => {
    const repo = await freshRepo();
    const messageId = a.messages[1]!.id;
    await repo.toggleBookmark(a.id, messageId, 'The key answer');
    expect((await repo.getMeta(a.id))!.bookmarks).toMatchObject([{ messageId, label: 'The key answer' }]);
    await repo.toggleBookmark(a.id, messageId);
    expect(await repo.getMeta(a.id)).toBeUndefined();
  });

  it('ignores ids that are not saved conversations', async () => {
    const repo = await freshRepo();
    expect(await repo.setFavorite(['missing:conversation'], true)).toBe(0);
    expect(await repo.allMeta()).toEqual([]);
  });

  it('survives saving the conversation again, and goes away when it is deleted', async () => {
    const repo = await freshRepo();
    await repo.addTags([a.id], ['keep']);
    await repo.save([{ ...a, title: `${a.title} (edited)`, updatedAt: (a.updatedAt ?? a.savedAt) + 5_000 }]);
    expect((await repo.getMeta(a.id))!.tags).toEqual(['keep']);
    await repo.delete([a.id]);
    expect(await repo.getMeta(a.id)).toBeUndefined();
  });

  it('is emptied by clear()', async () => {
    const repo = await freshRepo();
    await repo.setFavorite([a.id], true);
    await repo.clear();
    expect(await repo.allMeta()).toEqual([]);
  });

  it('normalizes tags', () => {
    expect(normalizeTags(['  #Rust  ', 'rust', '', 'two   words'])).toEqual(['Rust', 'two words']);
  });
});

describe('backup', () => {
  it('carries meta, and restores the newest copy into another library', async () => {
    const source = await freshRepo();
    await source.addTags([a.id], ['kafka']);
    await source.setNote(a.id, 'note');
    const bytes = new TextEncoder().encode(JSON.stringify(makeBackup(await source.snapshot())));
    const result = importFromBytes(bytes, 'backup.json');
    expect(result.extras!.meta).toHaveLength(1);

    const target = await freshRepo(1_000_000);
    await target.mergeExtras(result.extras!);
    expect(await target.getMeta(a.id)).toMatchObject({ tags: ['kafka'], note: 'note' });
    // An older copy never overwrites newer work.
    await target.setNote(a.id, 'newer');
    await target.mergeExtras(result.extras!);
    expect((await target.getMeta(a.id))!.note).toBe('newer');
  });

  it('reads an older backup that has no meta', () => {
    const old = { format: 'yapshelf-backup', version: 2, exportedAt: new Date(0).toISOString(), conversations: [a], projects: [], projectConversations: [], items: [], memoryRevisions: [] };
    const result = importFromBytes(new TextEncoder().encode(JSON.stringify(old)), 'old.json');
    expect(result.extras!.meta).toEqual([]);
  });
});

describe('nested projects', () => {
  it('nests, refuses cycles, and moves children up when a parent is deleted', async () => {
    const repo = await freshRepo();
    const top = await repo.createProject({ name: 'Top' });
    const mid = await repo.createProject({ name: 'Mid' });
    const leaf = await repo.createProject({ name: 'Leaf' });
    await repo.moveProject(mid.id, top.id);
    await repo.moveProject(leaf.id, mid.id);
    await expect(repo.moveProject(top.id, leaf.id)).rejects.toThrow(/inside itself/);
    await expect(repo.moveProject(top.id, top.id)).rejects.toThrow(/inside itself/);
    await repo.deleteProject(mid.id);
    expect((await repo.listProjects()).find((p) => p.id === leaf.id)!.parentId).toBe(top.id);
    await repo.moveProject(leaf.id, undefined);
    expect((await repo.listProjects()).find((p) => p.id === leaf.id)!.parentId).toBeUndefined();
  });
});

describe('links and groups made by hand', () => {
  it('keeps one link between two chats, whichever way it was made, until it is removed', async () => {
    const repo = await freshRepo();
    await repo.linkChats(a.id, b.id);
    await repo.linkChats(b.id, a.id);
    await repo.linkChats(a.id, a.id);
    expect((await repo.allMeta()).flatMap((m) => m.links ?? [])).toEqual([b.id]);
    await repo.save([a]);
    expect((await repo.getMeta(a.id))?.links).toEqual([b.id]);
    await repo.unlinkChats(b.id, a.id);
    expect(await repo.allMeta()).toEqual([]);
  });

  it('puts chats in one group at a time, renames it and lets them out again', async () => {
    const repo = await freshRepo();
    await repo.groupChats([a.id, b.id], '  Kitchen   plans ');
    expect((await repo.allMeta()).map((m) => m.group)).toEqual(['Kitchen plans', 'Kitchen plans']);
    await repo.groupChats([b.id], 'Trips');
    await repo.renameGroup('kitchen PLANS', 'Kitchen');
    expect((await repo.getMeta(a.id))?.group).toBe('Kitchen');
    expect((await repo.getMeta(b.id))?.group).toBe('Trips');
    await repo.groupChats([a.id, b.id], undefined);
    expect(await repo.allMeta()).toEqual([]);
    await expect(repo.groupChats([a.id], '   ')).rejects.toThrow(/name/i);
  });

  it('travels in a backup and leaves the star and tags alone', async () => {
    const repo = await freshRepo();
    await repo.addTags([a.id], ['reading']);
    await repo.linkChats(a.id, b.id);
    await repo.groupChats([a.id], 'Kitchen');
    const { extras } = importFromBytes(new TextEncoder().encode(JSON.stringify(makeBackup(await repo.snapshot()))), 'backup.json');
    const other = await freshRepo(1_000_000);
    await other.mergeExtras(extras!);
    expect(await other.getMeta(a.id)).toMatchObject({ tags: ['reading'], links: [b.id], group: 'Kitchen' });
  });
});
