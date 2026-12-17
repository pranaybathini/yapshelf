import Dexie from 'dexie';
import { Repository, YapShelfDB } from '../../src/db';
import { importFromBytes } from '../../src/import/files';
import { discardSafetyCopy, readSafetyCopy, takeSafetyCopy } from '../../src/safety-copy';
import { parseChatGptExport } from '../../src/import/chatgpt';
import { chatgptExport } from '../fixtures/data';

let n = 0;
const names = () => ({ name: `lib-${Date.now()}-${n++}`, safetyName: `safe-${Date.now()}-${n++}` });
const fresh = () => ({ name: `lib-${Date.now()}-${n++}` });
const chats = parseChatGptExport(chatgptExport, 1).conversations;

/** A library written by the previous build: database version 5, no images table. */
async function writeVersion5(name: string) {
  const v5 = new Dexie(name);
  v5.version(5).stores({
    conversations: 'id, provider, kind, savedAt, updatedAt',
    projects: 'id, updatedAt',
    projectConversations: '[projectId+conversationId], projectId, conversationId',
    items: 'id, projectId, conversationId, type, review, updatedAt, contentHash, supersededBy',
    memoryRevisions: 'id, projectId, createdAt',
    activity: 'id, at, projectId',
    conversationMeta: 'conversationId, updatedAt, favoritedAt, archivedAt, *tags',
    smartFolders: 'id, updatedAt',
    prompts: 'id, updatedAt, favoritedAt, lastUsedAt, *tags',
  });
  await v5.table('conversations').bulkPut(chats);
  await v5.table('prompts').put({ id: 'p1aaaaaa-0000', title: 'Hello', body: 'Say hi', createdAt: 1, updatedAt: 1, usedCount: 0 });
  v5.close();
}

describe('safety copy before a storage upgrade', () => {
  it('saves the old library as a backup file before the upgrade, and the upgrade still works', async () => {
    const o = names();
    await writeVersion5(o.name);
    expect(await takeSafetyCopy(o)).toBe('taken');
    // The old database was only read, never upgraded, by the copy.
    const peek = new Dexie(o.name);
    await peek.open();
    expect(peek.verno).toBe(5);
    peek.close();

    const copy = await readSafetyCopy(o.safetyName);
    expect(copy).toMatchObject({ fromVersion: 5, conversations: chats.length });
    const restored = importFromBytes(new TextEncoder().encode(copy!.json), 'before.json');
    expect(restored.kind).toBe('backup');
    expect(restored.conversations).toHaveLength(chats.length);
    expect(restored.extras?.prompts).toHaveLength(1);

    const repo = new Repository(new YapShelfDB(o.name));
    expect(await repo.count()).toBe(chats.length);
  });

  it('keeps the first copy, and does nothing for a library already on the current version or an empty one', async () => {
    const o = names();
    await writeVersion5(o.name);
    expect(await takeSafetyCopy(o)).toBe('taken');
    expect(await takeSafetyCopy(o)).toBe('not-needed');
    await new Repository(new YapShelfDB(o.name)).count(); // upgrade
    expect(await takeSafetyCopy({ ...o, safetyName: `other-${n++}` })).toBe('not-needed');
    expect(await takeSafetyCopy(fresh())).toBe('not-needed'); // nothing on disk yet
  });

  it('can be discarded', async () => {
    const o = names();
    await writeVersion5(o.name);
    await takeSafetyCopy(o);
    await discardSafetyCopy(o.safetyName);
    expect(await readSafetyCopy(o.safetyName)).toBeNull();
  });
});

describe('the database makes the copy itself when it is first opened', () => {
  it('copies the old library before upgrading it, with no extra call', async () => {
    const name = `auto-${Date.now()}-${n++}`;
    await writeVersion5(name);
    const repo = new Repository(new YapShelfDB(name));
    expect(await repo.count()).toBe(chats.length); // first query opens, and so upgrades, the database
    const copy = await readSafetyCopy(`${name}-safety-copy`);
    expect(copy).toMatchObject({ fromVersion: 5, conversations: chats.length });
  });
});
