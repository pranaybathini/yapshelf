import { exportAllZip } from '../../src/export';
import { importFromBytes, importFromJson, makeBackup } from '../../src/import/files';
import type { StoredImage } from '../../src/images';
import { Repository, YapShelfDB } from '../../src/db';
import { mergeBackup, pictureFile, pictureFiles, restorePictures } from '../../src/restore';
import { saveBranch } from '../../src/studio';
import { conv } from './knowledge-fixture';

const create = () => new Repository(new YapShelfDB(crypto.randomUUID()));
const LINK = 'https://images.openai.com/static-rsc-4/roses';
const withPicture = () => conv('roses', 'Roses', 'chatgpt', ['Show me roses', `Here: ![roses](${LINK})`]);
const picture = (conversationId: string, over: Partial<StoredImage> = {}): StoredImage => ({
  conversationId,
  url: LINK,
  type: 'image/png',
  bytes: new Uint8Array([1, 2, 3]),
  size: 3,
  savedAt: 5,
  ...over,
});

it('puts a whole library back: chats, projects, branches and pictures', async () => {
  const from = create();
  const chat = withPicture();
  await from.save([chat]);
  const project = await from.createProject({ name: 'Garden' });
  await from.assign(project.id, [chat.id]);
  await saveBranch(from.database, { id: 'branch-one', conversationId: chat.id, messageId: chat.messages[0]!.id, title: 'White ones', turns: [{ role: 'user', content: 'And white?' }], at: 9 });
  const { portableBackup } = await import('../../src/sealed');
  const file = importFromJson(JSON.parse(JSON.stringify(await portableBackup(from))));

  const to = create();
  expect((await mergeBackup(to, file)).added).toBe(1);
  expect(await to.get(chat.id)).toEqual(chat);
  expect((await to.snapshot()).projectConversations).toHaveLength(1);
  expect(await to.database.branches.count()).toBe(1);

  const names = new Map([[await pictureFile(chat.id, LINK, 'image/png'), new Uint8Array([1, 2, 3])]]);
  const read = async (name: string) => names.get(name);
  expect(await restorePictures(to, [chat.id], [...names.keys()], read)).toBe(1);
  expect(await to.getImage(chat.id, LINK)).toMatchObject({ type: 'image/png', size: 3, bytes: new Uint8Array([1, 2, 3]) });
  // The chat's own record of what is on this device counts it too.
  expect(await to.database.receipts.get(chat.id)).toMatchObject({ local: 1, total: 1 });
  expect(await restorePictures(to, [chat.id], [...names.keys()], read)).toBe(0);
});

it('leaves out files that are not a picture of these chats, empty or too large', async () => {
  const repo = create();
  const chat = withPicture();
  await repo.save([chat]);
  const own = await pictureFile(chat.id, LINK, 'image/png');
  const read = (bytes: Uint8Array) => async () => bytes;
  expect(await restorePictures(repo, [chat.id], ['notes.txt', await pictureFile('chatgpt:other', LINK, 'image/png')], read(new Uint8Array([1])))).toBe(0);
  expect(await restorePictures(repo, [chat.id], [own.replace('.png', '.svg')], read(new Uint8Array([1])))).toBe(0);
  expect(await restorePictures(repo, [chat.id], [own], read(new Uint8Array(0)))).toBe(0);
  expect(await restorePictures(repo, [chat.id], [own], read(new Uint8Array(10 * 1024 * 1024 + 1)))).toBe(0);
  expect(await repo.getImage(chat.id, LINK)).toBeNull();
});

it('names a picture without giving away the chat or the link', async () => {
  const name = await pictureFile('chatgpt:roses', LINK, 'image/jpeg');
  expect(name).toMatch(/^[0-9a-f]{40}\.jpg$/);
  expect(await pictureFile('chatgpt:tulips', LINK, 'image/jpeg')).not.toBe(name);
});

it('keeps the pictures in “Export everything” and brings them back from the zip', async () => {
  const from = create();
  const chat = withPicture();
  await from.save([chat]);
  await from.saveImages(chat.id, [picture(chat.id)]);
  const snapshot = await from.snapshot();
  const { files, left } = await pictureFiles(from);
  expect([...files]).toEqual([[await pictureFile(chat.id, LINK, 'image/png'), new Uint8Array([1, 2, 3])]]);
  expect(left).toBe(0);
  expect(await pictureFiles(from, 2)).toEqual({ files: new Map(), left: 1 });
  const result = importFromBytes(exportAllZip(snapshot, new Date(2026, 0, 1), files), 'yapshelf-export.zip');
  expect(result.conversations).toHaveLength(1);
  expect([...result.pictures!.keys()]).toEqual([...files.keys()]);

  const to = create();
  await mergeBackup(to, result);
  expect(await restorePictures(to, [chat.id], [...result.pictures!.keys()], async (name) => result.pictures!.get(name))).toBe(1);
  expect(importFromJson(makeBackup(snapshot)).pictures).toBeUndefined();
});
