import Dexie from 'dexie';
import { Repository, YapShelfDB } from '../../src/db';
import { isEmptyFilter, matchesFolder, type FolderContext } from '../../src/folders';
import { importFromBytes, makeBackup } from '../../src/import/files';
import { parseChatGptExport } from '../../src/import/chatgpt';
import { parseClaudeExport } from '../../src/import/claude';
import { chatgptExport, claudeExport } from '../fixtures/data';

const chatgpt = parseChatGptExport(chatgptExport, 1).conversations;
const claude = parseClaudeExport(claudeExport, 1).conversations;
const [a, b] = [chatgpt[0]!, claude[0]!];

let n = 0;
async function freshRepo(start = 1_000): Promise<Repository> {
  let t = start;
  const repo = new Repository(new YapShelfDB(`folders-${Date.now()}-${n++}`), () => (t += 10));
  await repo.save([a, b]);
  return repo;
}

async function contextOf(repo: Repository): Promise<FolderContext> {
  const meta = new Map((await repo.allMeta()).map((m) => [m.conversationId, m]));
  const links = await repo.allProjectLinks();
  return {
    meta,
    projectsOf: (id) => links.filter((l) => l.conversationId === id).map((l) => l.projectId),
    itemsOf: () => [],
  };
}

describe('migration from version 3', () => {
  it('keeps everything and adds the empty folders table', async () => {
    const name = `folders-migrate-${n++}`;
    const v3 = new Dexie(name);
    v3.version(1).stores({ conversations: 'id, provider, kind, savedAt, updatedAt' });
    v3.version(2).stores({
      conversations: 'id, provider, kind, savedAt, updatedAt',
      projects: 'id, updatedAt',
      projectConversations: '[projectId+conversationId], projectId, conversationId',
      items: 'id, projectId, conversationId, type, review, updatedAt, contentHash, supersededBy',
      memoryRevisions: 'id, projectId, createdAt',
      activity: 'id, at, projectId',
    });
    v3.version(3).stores({
      conversations: 'id, provider, kind, savedAt, updatedAt',
      projects: 'id, updatedAt',
      projectConversations: '[projectId+conversationId], projectId, conversationId',
      items: 'id, projectId, conversationId, type, review, updatedAt, contentHash, supersededBy',
      memoryRevisions: 'id, projectId, createdAt',
      activity: 'id, at, projectId',
      conversationMeta: 'conversationId, updatedAt, favoritedAt, archivedAt, *tags',
    });
    await v3.table('conversations').bulkPut([a, b]);
    await v3.table('conversationMeta').put({ conversationId: a.id, tags: ['keep'], updatedAt: 5 });
    v3.close();

    const db = new YapShelfDB(name);
    const repo = new Repository(db);
    expect(await repo.count()).toBe(2);
    expect((await repo.getMeta(a.id))!.tags).toEqual(['keep']);
    expect(db.verno).toBe(4);
    expect(await repo.listFolders()).toEqual([]);
  });
});

describe('smart folders', () => {
  it('creates, renames, changes the filter and deletes', async () => {
    const repo = await freshRepo();
    const f = await repo.createFolder({ name: ' Kafka work ', filter: { tag: 'kafka', favorites: true } });
    expect(f.name).toBe('Kafka work');
    await repo.updateFolder(f.id, { name: 'Streaming', filter: { tag: 'kafka' } });
    expect(await repo.listFolders()).toMatchObject([{ name: 'Streaming', filter: { tag: 'kafka' } }]);
    await repo.deleteFolder(f.id);
    expect(await repo.listFolders()).toEqual([]);
    await expect(repo.createFolder({ name: '  ', filter: {} })).rejects.toThrow(/Name the folder/);
    await expect(repo.updateFolder('missing-folder', { name: 'x' })).rejects.toThrow(/no longer exists/);
  });

  it('travels in backups and an older copy never wins', async () => {
    const source = await freshRepo();
    await source.createFolder({ name: 'Mine', filter: { favorites: true } });
    const result = importFromBytes(new TextEncoder().encode(JSON.stringify(makeBackup(await source.snapshot()))), 'b.json');
    expect(result.extras!.folders).toHaveLength(1);
    const target = await freshRepo(1_000_000);
    await target.mergeExtras(result.extras!);
    expect((await target.listFolders()).map((f) => f.name)).toEqual(['Mine']);
    await target.updateFolder((await target.listFolders())[0]!.id, { name: 'Renamed here' });
    await target.mergeExtras(result.extras!);
    expect((await target.listFolders())[0]!.name).toBe('Renamed here');
  });

  it('is emptied by clear()', async () => {
    const repo = await freshRepo();
    await repo.createFolder({ name: 'x', filter: {} });
    await repo.clear();
    expect(await repo.listFolders()).toEqual([]);
  });
});

describe('matchesFolder', () => {
  it('shows only active conversations unless the folder asks for the archive', async () => {
    const repo = await freshRepo();
    await repo.archiveConversations([a.id], true);
    const ctx = await contextOf(repo);
    expect(matchesFolder(a, {}, ctx)).toBe(false);
    expect(matchesFolder(a, { archived: true }, ctx)).toBe(true);
    expect(matchesFolder(b, {}, ctx)).toBe(true);
    expect(matchesFolder(b, { archived: true }, ctx)).toBe(false);
  });

  it('combines favourites, tags (any case), provider, text and projects', async () => {
    const repo = await freshRepo();
    await repo.setFavorite([a.id], true);
    await repo.addTags([a.id], ['Kafka']);
    const project = await repo.createProject({ name: 'P' });
    await repo.assign(project.id, [b.id]);
    const ctx = await contextOf(repo);
    expect(matchesFolder(a, { favorites: true, tag: 'kafka' }, ctx)).toBe(true);
    expect(matchesFolder(b, { favorites: true }, ctx)).toBe(false);
    expect(matchesFolder(a, { provider: a.provider }, ctx)).toBe(true);
    expect(matchesFolder(a, { provider: a.provider === 'claude' ? 'chatgpt' : 'claude' }, ctx)).toBe(false);
    expect(matchesFolder(b, { projectId: project.id }, ctx)).toBe(true);
    expect(matchesFolder(a, { projectId: project.id }, ctx)).toBe(false);
    expect(matchesFolder(a, { projectId: 'none' }, ctx)).toBe(true);
    expect(matchesFolder(b, { projectId: 'none' }, ctx)).toBe(false);
    expect(matchesFolder(a, { text: a.title.slice(1, 5).toUpperCase() }, ctx)).toBe(true);
    expect(matchesFolder(a, { text: 'zzzz-not-there' }, ctx)).toBe(false);
  });

  it('knows an empty filter', () => {
    expect(isEmptyFilter({})).toBe(true);
    expect(isEmptyFilter({ text: '  ' })).toBe(true);
    expect(isEmptyFilter({ tag: 'x' })).toBe(false);
  });
});
