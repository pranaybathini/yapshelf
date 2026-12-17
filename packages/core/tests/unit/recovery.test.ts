import Dexie from 'dexie';
import { strFromU8, unzipSync, zipSync } from 'fflate';
import { Repository, YapShelfDB } from '../../src/db';
import { LibraryView } from '../../src/snapshot';
import { parseChatGptExport } from '../../src/import/chatgpt';
import { chatgptExport } from '../fixtures/data';
import { receive, recover, resolveRecovery, sourceKey } from '../../src/recovery';
import { handoff, verifyHandoff } from '../../src/handoff';
const chat = parseChatGptExport(chatgptExport, 1).conversations[0]!;
const fresh = () => new Repository(new YapShelfDB(crypto.randomUUID()));
it('opens a v7 database without losing chats or stored media', async () => {
  const name = crypto.randomUUID(),
    old = new Dexie(name);
  old
    .version(7)
    .stores({ conversations: 'id, provider, kind, savedAt, updatedAt', images: '[conversationId+url], conversationId' });
  await old.table('conversations').put(chat);
  await old.table('images').put({ conversationId: chat.id, url: 'https://chatgpt.com/a', size: 5 });
  old.close();
  const repo = new Repository(new YapShelfDB(name));
  expect(await repo.get(chat.id)).toEqual(chat);
  expect((await repo.getImage(chat.id, 'https://chatgpt.com/a'))?.size).toBe(5);
  expect(await repo.database.recovery.count()).toBe(0);
  expect(await repo.database.receipts.count()).toBe(0);
  expect(repo.database.verno).toBe(8);
});
it('quarantines shorter imports, protects a stale review and keeps project links after approval', async () => {
  const repo = fresh();
  await receive(repo, [chat]);
  const p = await repo.createProject({ name: 'My work' });
  await repo.assign(p.id, [chat.id]);
  const shorter = { ...chat, updatedAt: Date.now(), messages: chat.messages.slice(0, 1) };
  for (let i = 0; i < 2; i++) expect((await receive(repo, [shorter], { importing: true })).review).toBe(1);
  expect(await repo.get(chat.id)).toEqual(chat);
  expect(await repo.database.recovery.count()).toBe(1);
  const row = (await repo.database.recovery.get(chat.id))!;
  await expect(resolveRecovery(repo, row, 'apply', shorter)).rejects.toThrow('changed');
  await resolveRecovery(repo, row, 'apply', chat);
  expect(await repo.get(chat.id)).toEqual(shorter);
  expect(await repo.projectIdsFor(chat.id)).toEqual([p.id]);
  expect((await receive(repo, [shorter])).unchanged).toBe(1);
  expect(await repo.database.recovery.count()).toBe(0);
});
it('auto-appends messages and never replaces edited text without review', async () => {
  const repo = fresh();
  await receive(repo, [chat]);
  const longer = { ...chat, messages: [...chat.messages, { id: 'x', role: 'user' as const, content: 'Next' }] };
  expect((await receive(repo, [longer])).updated).toBe(1);
  const edited = { ...longer, messages: longer.messages.map((m) => ({ ...m, content: 'Changed' })) };
  await receive(repo, [edited]);
  await resolveRecovery(repo, (await repo.database.recovery.get(chat.id))!, 'dismiss');
  expect(await repo.get(chat.id)).toEqual(longer);
  await repo.delete([chat.id]);
  expect(await repo.database.receipts.count()).toBe(0);
});
it('distinguishes reminders, excerpts and matching full conversations', async () => {
  const repo = fresh();
  const url = 'https://chatgpt.com/c/' + chat.sourceId;
  expect(sourceKey(url + '?x=1')).toBe(chat.id);
  expect(() => sourceKey('https://chatgpt.com.example.org/c/abc')).toThrow();
  const projectId = (await repo.createProject({ name: 'Local' })).id;
  await recover(repo, { url, text: '', projectId });
  expect(await repo.count()).toBe(0);
  await receive(repo, [chat]);
  const reminder = (await repo.database.recovery.toArray())[0]!;
  await resolveRecovery(repo, reminder, 'apply', chat);
  expect(await repo.projectIdsFor(chat.id)).toEqual([projectId]);
  await recover(repo, { text: '## Hello', url });
  expect(await repo.count()).toBe(2);
  await repo.clear();
  expect(await repo.database.recovery.count()).toBe(0);
  expect(await repo.database.receipts.count()).toBe(0);
});
it('exports offline evidence, detects damaged files and inventories missing pictures', async () => {
  const repo = fresh();
  const url = 'https://chatgpt.com/pic.png';
  const c = {
    ...chat,
    messages: [
      { id: 'photo', role: 'user' as const, content: '## Heading\n![photo](' + url + ') ![lost](https://example.com/missing)' },
    ],
  };
  const saved = await receive(repo, [c], {
    pictures: [{ conversationId: c.id, url, type: 'image/png', bytes: new Uint8Array([1, 2, 3]), size: 3, savedAt: 1 }],
  });
  expect(saved.receipt).toMatchObject({ bytes: 3, local: 1, total: 2 });
  const p = await repo.createProject({ name: 'Research' });
  await repo.assign(p.id, [chat.id]);
  await repo.createItem({ type: 'decision', content: 'Keep it local', projectId: p.id });
  const zip = await handoff(repo, new LibraryView(await repo.snapshot()), p.id);
  expect(await verifyHandoff(zip.bytes)).toBe(3);
  const files = unzipSync(zip.bytes);
  expect(strFromU8(files['chats/1.md']!)).toContain('../media/1.png');
  expect(strFromU8(files['Handoff.md']!)).toContain('Keep it local');
  expect(zip.missing).toBe(1);
  files['media/1.png'] = new Uint8Array([0]);
  await expect(verifyHandoff(zipSync(files, { level: 0 }))).rejects.toThrow('damaged');
});
