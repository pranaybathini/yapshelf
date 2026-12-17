import Dexie from 'dexie';
import { Repository, YapShelfDB } from '../../src/db';
import { saveBranch, saveWorkflow, readStudio, mergeStudio } from '../../src/studio';
import { meaningIndex, overlaps, relevantDecisions } from '../../src/discovery';
import { chatgptExport } from '../fixtures/data';
import { parseChatGptExport } from '../../src/import/chatgpt';
import { importFromBytes, makeBackup } from '../../src/import/files';
import { exportStudioZip } from '../../src/export';
const chat = parseChatGptExport(chatgptExport, 1).conversations[0]!;
function fresh() {
  return new Repository(new YapShelfDB(crypto.randomUUID()));
}

it('upgrades a version 6 library without changing its saved prompts or conversations', async () => {
  const name = crypto.randomUUID();
  const old = new Dexie(name);
  old.version(6).stores({
    conversations: 'id, provider, kind, savedAt, updatedAt',
    projects: 'id, updatedAt',
    projectConversations: '[projectId+conversationId], projectId, conversationId',
    items: 'id, projectId, conversationId, type, review, updatedAt, contentHash, supersededBy',
    memoryRevisions: 'id, projectId, createdAt',
    activity: 'id, at, projectId',
    conversationMeta: 'conversationId, updatedAt, favoritedAt, archivedAt, *tags',
    smartFolders: 'id, updatedAt',
    prompts: 'id, updatedAt, favoritedAt, lastUsedAt, *tags',
    images: '[conversationId+url], conversationId',
  });
  await old.table('conversations').put(chat);
  await old.table('prompts').put({ id: 'saved-1234', title: 'Old', body: 'Keep me', usedCount: 0, createdAt: 1, updatedAt: 1 });
  old.close();
  const db = new YapShelfDB(name);
  expect(await db.conversations.get(chat.id)).toEqual(chat);
  expect((await db.prompts.get('saved-1234'))?.body).toBe('Keep me');
  expect(db.verno).toBe(8);
  expect(await readStudio(db)).toEqual({ branches: [], workflows: [], history: [] });
});

it('round trips studio data, keeps history through restore and clears dependent records', async () => {
  const repo = fresh(),
    db = repo.database;
  await repo.save([chat]);
  const p = await repo.createPrompt({ title: 'Plan', body: 'One' });
  await repo.updatePrompt(p.id, { body: 'Two' });
  await saveWorkflow(db, { id: 'flow1', steps: [p.id, p.id], title: 'Together' });
  await saveBranch(db, {
    id: 'path1',
    at: 100,
    conversationId: chat.id,
    messageId: chat.messages[0]!.id,
    title: 'Alternate',
    turns: [{ role: 'user', content: 'Try again' }],
  });
  const data = await readStudio(db);
  expect(data.history[0]?.snapshot.body).toBe('One');
  const snapshot = await repo.snapshot();
  const json = new TextEncoder().encode(JSON.stringify({ ...makeBackup(snapshot), studio: data }));
  for (const bytes of [json, exportStudioZip(snapshot, new Date(), data)]) {
    const result = importFromBytes(bytes, 'backup.json');
    const dest = fresh();
    await dest.save(result.conversations);
    await dest.mergeExtras(result.extras!);
    await mergeStudio(dest.database, result.studio!);
    await mergeStudio(dest.database, result.studio!);
    expect(await readStudio(dest.database)).toEqual(data);
    await dest.delete([chat.id]);
    await dest.deletePrompt(p.id);
    expect(await readStudio(dest.database)).toEqual({ history: [], branches: [], workflows: [] });
  }
  await repo.clear();
  expect(await readStudio(db)).toEqual({ history: [], branches: [], workflows: [] });
});
it('matches meaning, learns from co-occurrence, finds duplicates and surfaces relevant outside decisions', async () => {
  const repo = fresh();
  await repo.save([
    {
      ...chat,
      title: 'Paris vacation',
      messages: [
        { ...chat.messages[0]!, content: 'Hiking maps alpine climbing' },
        { ...chat.messages[1]!, content: 'Bouldering maps alpine climbing' },
      ],
    },
  ]);
  const a = await repo.createPrompt({ title: 'A', body: 'Compare the costs of both options and provide source references' });
  const b = await repo.createPrompt({ title: 'B', body: a.body + ' please' });
  expect(overlaps([a, b])).toHaveLength(1);
  const project = await repo.createProject({ name: 'Travel' });
  await repo.createItem({ type: 'decision', title: 'Holiday cabin', content: 'Choose the mountain cabin', review: 'approved' });
  const snapshot = await repo.snapshot();
  const search = meaningIndex(snapshot);
  expect(search('trip').hits[0]?.title).toBe('Paris vacation');
  expect(search('hiking').hits.some((h) => h.snippet?.includes('Bouldering'))).toBe(true);
  expect(search('trip', '', project.id).total).toBe(0);
  expect(relevantDecisions(snapshot, project.id)[0]?.item.title).toBe('Holiday cabin');
});
