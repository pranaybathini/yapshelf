import Dexie from 'dexie';
import { Repository, YapShelfDB } from '../../src/db';
import { importFromBytes, makeBackup } from '../../src/import/files';
import { fillPrompt, promptVariables } from '../../src/model';

let n = 0;
function freshRepo(start = 1_000): Repository {
  let t = start;
  return new Repository(new YapShelfDB(`prompts-${Date.now()}-${n++}`), () => (t += 10));
}

describe('placeholders', () => {
  it('lists each name once, in order, trimming spaces', () => {
    expect(promptVariables('Write to {{ person }} about {{topic}}. Thank {{person}}.')).toEqual(['person', 'topic']);
    expect(promptVariables('no placeholders, {single} or {{ }} or {{1bad}}')).toEqual([]);
  });

  it('fills what it can and leaves the rest as written', () => {
    expect(fillPrompt('Hi {{name}}, re {{topic}}', { name: 'Sam' })).toBe('Hi Sam, re {{topic}}');
    expect(fillPrompt('Hi {{ name }}', { name: 'Sam' })).toBe('Hi Sam');
    expect(fillPrompt('{{a}}{{a}}', { a: '$&' })).toBe('$&$&');
    expect(fillPrompt('Hi {{name}}', { name: '' })).toBe('Hi {{name}}');
  });
});

describe('migration from version 4', () => {
  it('keeps everything and adds the empty prompts table', async () => {
    const name = `prompts-migrate-${n++}`;
    const old = new Dexie(name);
    const base = {
      conversations: 'id, provider, kind, savedAt, updatedAt',
      projects: 'id, updatedAt',
      projectConversations: '[projectId+conversationId], projectId, conversationId',
      items: 'id, projectId, conversationId, type, review, updatedAt, contentHash, supersededBy',
      memoryRevisions: 'id, projectId, createdAt',
      activity: 'id, at, projectId',
    };
    old.version(1).stores({ conversations: base.conversations });
    old.version(2).stores(base);
    old.version(3).stores({ ...base, conversationMeta: 'conversationId, updatedAt, favoritedAt, archivedAt, *tags' });
    old.version(4).stores({ ...base, conversationMeta: 'conversationId, updatedAt, favoritedAt, archivedAt, *tags', smartFolders: 'id, updatedAt' });
    await old.table('smartFolders').put({ id: 'folder-one', name: 'Keep me', filter: {}, createdAt: 1, updatedAt: 1 });
    old.close();
    const db = new YapShelfDB(name);
    const repo = new Repository(db);
    expect(db.verno).toBe(5);
    expect((await repo.listFolders()).map((f) => f.name)).toEqual(['Keep me']);
    expect(await repo.listPrompts()).toEqual([]);
  });
});

describe('prompt library', () => {
  it('creates, edits, tags, stars, counts uses and deletes', async () => {
    const repo = freshRepo();
    const p = await repo.createPrompt({ title: ' Summarise ', body: 'Summarise {{text}} in 3 bullets', tags: ['writing', '#Writing', 'short'] });
    expect(p).toMatchObject({ title: 'Summarise', tags: ['writing', 'short'], usedCount: 0 });
    const edited = await repo.updatePrompt(p.id, { body: 'Summarise {{text}} for {{audience}}', tags: [] });
    expect(edited.tags).toBeUndefined();
    expect(edited.updatedAt).toBeGreaterThan(p.updatedAt);
    await repo.setPromptFavorite(p.id, true);
    await repo.markPromptUsed(p.id);
    await repo.markPromptUsed(p.id);
    expect((await repo.listPrompts())[0]).toMatchObject({ usedCount: 2, favoritedAt: expect.any(Number), lastUsedAt: expect.any(Number) });
    await repo.setPromptFavorite(p.id, false);
    expect((await repo.listPrompts())[0]!.favoritedAt).toBeUndefined();
    await repo.deletePrompt(p.id);
    expect(await repo.listPrompts()).toEqual([]);
  });

  it('refuses empty prompts and edits to a prompt that is gone', async () => {
    const repo = freshRepo();
    await expect(repo.createPrompt({ title: ' ', body: 'x' })).rejects.toThrow(/Name the prompt/);
    await expect(repo.createPrompt({ title: 'x', body: '  ' })).rejects.toThrow(/Write the prompt/);
    await expect(repo.updatePrompt('missing-prompt', { title: 'x' })).rejects.toThrow(/no longer exists/);
  });

  it('travels in backups, newest copy wins, and clear() empties it', async () => {
    const source = freshRepo();
    await source.createPrompt({ title: 'Mine', body: 'Do {{this}}' });
    const result = importFromBytes(new TextEncoder().encode(JSON.stringify(makeBackup(await source.snapshot()))), 'b.json');
    expect(result.extras!.prompts).toHaveLength(1);
    const target = freshRepo(1_000_000);
    await target.mergeExtras(result.extras!);
    const got = (await target.listPrompts())[0]!;
    expect(got.title).toBe('Mine');
    await target.updatePrompt(got.id, { title: 'Edited here' });
    await target.mergeExtras(result.extras!);
    expect((await target.listPrompts())[0]!.title).toBe('Edited here');
    await target.clear();
    expect(await target.listPrompts()).toEqual([]);
  });
});
