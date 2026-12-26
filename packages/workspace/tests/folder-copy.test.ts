import { Repository, YapShelfDB } from '@yapshelf/core/db';
import type { StoredImage } from '@yapshelf/core/images';
import { LIBRARY_FILE } from '@yapshelf/core/inbox';
import { saveBranch } from '@yapshelf/core/studio';
import type { Conversation } from '@yapshelf/core/schema';
import { describe, expect, it } from 'vitest';
import { createActions } from '../src/data/actions';
import { FolderSync } from '../src/sync/folder';
import { memorySyncStore } from '../src/sync/store';
import { FakeDir } from './fake-folder';
import { makeBackend, syntheticConversations } from './helpers';

/** Everything Chrome erases with the extension: the library and what it knew about the folder. */
function install(dir: FakeDir) {
  const repo = new Repository(new YapShelfDB(`copy-${Math.random()}`));
  const store = memorySyncStore();
  const sync = new FolderSync({ repo, store, pickDirectory: async () => dir, debounceMs: 5 });
  return { repo, store, sync };
}

const LINK = 'https://images.openai.com/static-rsc-4/roses';
const roses: Conversation = {
  ...syntheticConversations(1)[0]!,
  id: 'chatgpt:roses-1234',
  provider: 'chatgpt',
  sourceId: 'roses-1234',
  title: 'Roses',
  messages: [
    { id: 'q', role: 'user', content: 'Show me roses' },
    { id: 'a', role: 'assistant', content: `Here: ![roses](${LINK})` },
  ],
};
const picture: StoredImage = { conversationId: roses.id, url: LINK, type: 'image/png', bytes: new Uint8Array([1, 2, 3]), size: 3, savedAt: 5 };
const pictures = (dir: FakeDir) => [...(dir.folders.get('yapshelf-pictures')?.files.keys() ?? [])];

async function filled(dir = new FakeDir()) {
  const first = install(dir);
  await first.repo.save([roses, ...syntheticConversations(3)]);
  await first.repo.saveImages(roses.id, [picture]);
  const project = await first.repo.createProject({ name: 'Garden' });
  await first.repo.assign(project.id, [roses.id]);
  await saveBranch(first.repo.database, { id: 'branch-one', conversationId: roses.id, messageId: 'q', title: 'White ones', turns: [{ role: 'user', content: 'And white?' }], at: 9 });
  await first.sync.choose();
  return { dir, ...first };
}

describe('the copy in a folder outlives the extension', () => {
  it('brings everything back after a reinstall, and never writes the empty library over it', async () => {
    const { dir } = await filled();
    const again = install(dir);
    const status = await again.sync.choose();
    expect(status).toMatchObject({ connected: true, restored: { conversations: 4, pictures: 1 } });
    expect(status.error).toBeUndefined();
    expect((await again.repo.snapshot()).conversations).toHaveLength(4);
    expect((await again.repo.snapshot()).projects.map((p) => p.name)).toEqual(['Garden']);
    expect((await again.repo.snapshot()).projectConversations).toHaveLength(1);
    expect(await again.repo.database.branches.count()).toBe(1);
    expect((await again.repo.getImage(roses.id, LINK))?.bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(dir.library().conversations).toHaveLength(4);
    expect(pictures(dir)).toHaveLength(1);
  });

  it('adds what the folder has to what is already here', async () => {
    const { dir } = await filled();
    const again = install(dir);
    await again.repo.save([{ ...roses, id: 'chatgpt:tulips-1234', sourceId: 'tulips-1234', title: 'Tulips' }]);
    expect(await again.sync.choose()).toMatchObject({ restored: { conversations: 4 } });
    expect(dir.library().conversations).toHaveLength(5);
  });

  it('leaves a library file it cannot read alone, and does not use that folder', async () => {
    for (const text of ['{"format":"yapshelf-backup","conv', '{"format":"yapshelf-backup","version":99,"conversations":[]}', '{"hello":1}']) {
      const dir = new FakeDir();
      dir.files.set(LIBRARY_FILE, text);
      const { sync } = install(dir);
      const status = await sync.choose();
      expect(status.connected).toBe(false);
      expect(status.error).toMatch(/was left as it is/);
      expect(dir.files.get(LIBRARY_FILE)).toBe(text);
      expect(dir.writes).toEqual([]);
    }
  });

  it('keeps the earlier file when some of its rows could not be read', async () => {
    const { dir } = await filled();
    const damaged = JSON.stringify({ ...dir.library(), conversations: [...dir.library().conversations, { id: 'broken' }] });
    dir.files.set(LIBRARY_FILE, damaged);
    await install(dir).sync.choose();
    const kept = [...dir.files.keys()].filter((name) => /^yapshelf-library-earlier-.*\.json$/.test(name));
    expect(kept).toHaveLength(1);
    expect(dir.files.get(kept[0]!)).toBe(damaged);
  });

  it('does not take suggestions from AI apps a second time after a reinstall', async () => {
    const { dir, repo, sync } = await filled();
    dir.inbox([{ id: 'inbox-entry-aaaa', at: 1, op: 'create_project', project: { name: 'From an app' } }]);
    await sync.syncNow();
    expect((await repo.snapshot()).projects).toHaveLength(2);
    const again = install(dir);
    await again.sync.choose();
    expect((await again.repo.snapshot()).projects).toHaveLength(2);
  });

  it('“Bring back” only takes a folder that has a library, and writes nothing to another one', async () => {
    const empty = new FakeDir('Documents');
    const { sync, store } = install(empty);
    expect(await sync.restore()).toMatchObject({ connected: false, error: expect.stringMatching(/no YapShelf library in “Documents”/) });
    expect(empty.writes).toEqual([]);
    expect(await store.getHandle()).toBeUndefined();
    const { dir } = await filled();
    expect(await install(dir).sync.restore()).toMatchObject({ connected: true, restored: { conversations: 4, pictures: 1 } });
  });

  it('says when a chat in the folder differs, and keeps both', async () => {
    const { dir } = await filled();
    const again = install(dir);
    await again.repo.save([{ ...roses, messages: [{ id: 'q', role: 'user', content: 'Something else entirely' }] }]);
    expect(await again.sync.choose()).toMatchObject({ restored: { conversations: 3, review: 1 } });
    expect((await again.repo.get(roses.id))?.messages[0]?.content).toBe('Something else entirely');
    expect(await again.repo.database.recovery.count()).toBe(1);
  });

  it('says nothing was brought back when the folder is new', async () => {
    const { sync } = install(new FakeDir());
    expect((await sync.choose()).restored).toBeUndefined();
    expect((await sync.status()).restored).toBeUndefined();
  });
});

describe('pictures in the folder', () => {
  it('writes each picture once and takes away only those of deleted chats', async () => {
    const { dir, repo, sync } = await filled();
    const folder = dir.folders.get('yapshelf-pictures')!;
    expect(pictures(dir)).toHaveLength(1);
    folder.files.set('mine.png', new Uint8Array([9]));
    const writes = folder.writes.length;
    await repo.createProject({ name: 'Another' });
    await sync.syncNow();
    expect(folder.writes).toHaveLength(writes);
    await repo.delete([roses.id]);
    await sync.syncNow();
    expect(pictures(dir)).toEqual(['mine.png']);
  });

  it('never takes away a file it did not write, also after a reinstall', async () => {
    const { dir } = await filled();
    dir.folders.get('yapshelf-pictures')!.files.set('mine.png', new Uint8Array([9]));
    const again = install(dir);
    await again.sync.choose();
    await again.repo.delete([roses.id]);
    await again.sync.syncNow();
    expect(pictures(dir)).toEqual(['mine.png']);
  });

  it('writes a picture again when its file is gone', async () => {
    const { dir, sync } = await filled();
    dir.folders.get('yapshelf-pictures')!.files.clear();
    await sync.syncNow();
    expect(pictures(dir)).toHaveLength(1);
  });

  it('makes no picture folder for a library without pictures', async () => {
    const dir = new FakeDir();
    const { repo, sync } = install(dir);
    await repo.save(syntheticConversations(2));
    await sync.choose();
    expect(dir.folders.size).toBe(0);
  });
});

it('follows changes without looking at the folder first, unless another page already does', async () => {
  const { dir, repo, store } = await filled();
  let elsewhere = true;
  const worker = new FolderSync({ repo, store, debounceMs: 5 });
  const stop = worker.follow({ unless: async () => elsewhere });
  const pause = () => new Promise((r) => setTimeout(r, 60));
  const before = dir.writes.length;
  await pause();
  expect(dir.writes).toHaveLength(before);
  await repo.createProject({ name: 'Seen by the open page' });
  await pause();
  expect(dir.writes).toHaveLength(before);
  elsewhere = false;
  await repo.createProject({ name: 'Saved with no page open' });
  await pause();
  expect(dir.library().projects).toHaveLength(3);
  stop();
});

it('clearing the library leaves the copy in the folder as it was', async () => {
  const { dir, repo, sync } = await filled();
  const stop = sync.start({ pollMs: 60_000 });
  const backend = makeBackend(repo, { capabilities: { captureTabs: false, folderSync: true }, folderSync: sync });
  await createActions(backend, () => {}).clearLibrary();
  await new Promise((r) => setTimeout(r, 60));
  stop();
  expect((await repo.snapshot()).conversations).toHaveLength(0);
  expect(dir.library().conversations).toHaveLength(4);
  expect(await sync.status()).toMatchObject({ connected: false });
});
