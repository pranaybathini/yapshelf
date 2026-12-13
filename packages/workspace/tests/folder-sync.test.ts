import { Repository, YapShelfDB } from '@yapshelf/core/db';
import { INBOX_FILE, LIBRARY_FILE, type LibraryFile } from '@yapshelf/core/inbox';
import { importFromJson } from '@yapshelf/core/import/files';
import { claudeExport } from '@yapshelf/core/testing/data';
import { describe, expect, it } from 'vitest';
import {
  browserDirectoryPicker,
  FolderSync,
  writeFileAtomically,
  type SyncDirectoryHandle,
  type SyncFileHandle,
  type SyncPermission,
} from '../src/sync/folder';
import { dexieSyncStore, memorySyncStore, SyncSettingsDB } from '../src/sync/store';

function domError(name: string): Error {
  const e = new Error(name);
  e.name = name;
  return e;
}

/** An in-memory folder that behaves like a FileSystemDirectoryHandle. */
class FakeDir implements SyncDirectoryHandle {
  readonly kind = 'directory' as const;
  files = new Map<string, string>();
  writes: string[] = [];
  permission: SyncPermission = 'granted';
  grantOnRequest = true;
  supportsMove = true;
  failWrites = false;

  constructor(readonly name = 'yapshelf-folder') {}

  async queryPermission(): Promise<SyncPermission> {
    return this.permission;
  }

  async requestPermission(): Promise<SyncPermission> {
    if (this.grantOnRequest) this.permission = 'granted';
    return this.permission;
  }

  async getFileHandle(name: string, options?: { create?: boolean }): Promise<SyncFileHandle> {
    if (this.permission !== 'granted') throw domError('NotAllowedError');
    if (!this.files.has(name)) {
      if (!options?.create) throw domError('NotFoundError');
      this.files.set(name, '');
    }
    const files = this.files;
    const writes = this.writes;
    const failing = () => this.failWrites;
    let current = name;
    const handle: SyncFileHandle = {
      kind: 'file',
      get name() {
        return current;
      },
      async getFile() {
        const text = files.get(current);
        if (text === undefined) throw domError('NotFoundError');
        return { text: async () => text };
      },
      async createWritable() {
        let buffer = '';
        return {
          write: async (data: string) => {
            if (failing()) throw domError('QuotaExceededError');
            buffer += data;
          },
          close: async () => {
            files.set(current, buffer);
            writes.push(current);
          },
          abort: async () => {},
        };
      },
    };
    if (this.supportsMove) {
      handle.move = async (newName: string) => {
        files.set(newName, files.get(current) ?? '');
        files.delete(current);
        current = newName;
      };
    }
    return handle;
  }

  async removeEntry(name: string): Promise<void> {
    this.files.delete(name);
  }

  library(): LibraryFile {
    return JSON.parse(this.files.get(LIBRARY_FILE)!) as LibraryFile;
  }

  inbox(entries: unknown[]): void {
    this.files.set(INBOX_FILE, JSON.stringify({ format: 'yapshelf-inbox', version: 1, entries }));
  }
}

const ID_A = 'inbox-entry-aaaa';
const ID_B = 'inbox-entry-bbbb';
const ID_C = 'inbox-entry-cccc';

function setup(dir = new FakeDir()) {
  const repo = new Repository(new YapShelfDB(`sync-${Math.random()}`), () => 1_000);
  const store = memorySyncStore();
  const synced: number[] = [];
  const sync = new FolderSync({ repo, store, pickDirectory: async () => dir, now: () => 5_000, onSynced: (at) => synced.push(at), debounceMs: 5 });
  return { dir, repo, store, sync, synced };
}

describe('folder sync for MCP', () => {
  it('writes the whole library as a v2 backup when a folder is chosen', async () => {
    const { dir, repo, sync, synced } = setup();
    await repo.save(importFromJson(claudeExport, 1).conversations);
    const project = await repo.createProject({ name: 'Trips' });
    expect(await sync.status()).toEqual({ connected: false });
    const status = await sync.choose();
    expect(status).toMatchObject({ connected: true, folderName: 'yapshelf-folder', lastSyncedAt: 5_000, inboxApplied: 0 });
    expect(status.needsPermission).toBeUndefined();
    const file = dir.library();
    expect(file).toMatchObject({ format: 'yapshelf-backup', version: 2, appliedInbox: [], exportedAt: new Date(5_000).toISOString() });
    expect(file.conversations).toHaveLength(2);
    expect(file.projects.map((p) => p.id)).toEqual([project.id]);
    // Written through a temporary file that was renamed into place.
    expect(dir.writes).toEqual([`${LIBRARY_FILE}.tmp`]);
    expect([...dir.files.keys()]).toEqual([LIBRARY_FILE]);
    expect(synced).toEqual([5_000]);
  });

  it('overwrites directly when the browser cannot rename', async () => {
    const dir = new FakeDir();
    dir.supportsMove = false;
    await writeFileAtomically(dir, LIBRARY_FILE, '{"a":1}');
    expect(dir.files.get(LIBRARY_FILE)).toBe('{"a":1}');
    expect(dir.files.has(`${LIBRARY_FILE}.tmp`)).toBe(false);
  });

  it('applies the MCP inbox as suggested items, once, and lists what it applied', async () => {
    const { dir, repo, sync } = setup();
    dir.inbox([
      { id: ID_A, at: 1, op: 'create_item', client: 'claude-desktop', item: { type: 'decision', content: 'Use Postgres' } },
      { id: ID_B, at: 2, op: 'create_project', project: { name: 'From MCP' } },
      { id: ID_C, at: 3, op: 'update_item', itemId: 'missing-item-1', patch: { title: 'x' } },
      { op: 'nonsense' },
    ]);
    const status = await sync.choose();
    expect(status.inboxApplied).toBe(2);
    expect(status.error).toBeUndefined();
    const items = await repo.listItems();
    expect(items).toEqual([expect.objectContaining({ content: 'Use Postgres', origin: 'mcp', review: 'suggested' })]);
    expect((await repo.listProjects()).map((p) => p.name)).toEqual(['From MCP']);
    // The rejected entry is listed too, so the server drops it instead of retrying forever.
    expect(dir.library().appliedInbox.sort()).toEqual([ID_A, ID_B, ID_C]);

    // A second sync does not apply anything again.
    expect((await sync.syncNow()).inboxApplied).toBe(0);
    expect(await repo.listItems()).toHaveLength(1);

    // Once the server has dropped the entries, the list shrinks with them.
    dir.inbox([]);
    await sync.syncNow();
    expect(dir.library().appliedInbox).toEqual([]);
  });

  it('says so when the inbox file is not an inbox', async () => {
    const { dir, sync } = setup();
    dir.files.set(INBOX_FILE, JSON.stringify({ format: 'something-else', entries: [] }));
    expect((await sync.choose()).error).toMatch(/not in a format/);
  });

  it('keeps going when the inbox is half written, and retries it next time', async () => {
    const { dir, repo, sync, store } = setup();
    await sync.choose();
    dir.files.set(INBOX_FILE, '{"format":"yapshelf-inbox","entr');
    const status = await sync.syncNow();
    expect(status.error).toMatch(/could not be read/);
    expect(dir.library()).toBeDefined();
    dir.inbox([{ id: ID_A, at: 1, op: 'create_item', item: { type: 'idea', content: 'Later' } }]);
    expect((await sync.syncNow()).error).toBeUndefined();
    expect(await repo.listItems()).toHaveLength(1);
    expect((await store.getState()).appliedInbox).toEqual([ID_A]);
  });

  it('does not rewrite an unchanged library on scheduled syncs, but does on Sync now', async () => {
    const { dir, repo, sync } = setup();
    await sync.choose();
    const before = dir.writes.length;
    await sync.syncIfAllowed();
    expect(dir.writes.length).toBe(before);
    await repo.createProject({ name: 'New' });
    await sync.syncIfAllowed();
    expect(dir.writes.length).toBe(before + 1);
    await sync.syncNow();
    expect(dir.writes.length).toBe(before + 2);
  });

  it('runs a debounced sync after changes', async () => {
    const { dir, repo, sync } = setup();
    await sync.choose();
    const before = dir.writes.length;
    await repo.createProject({ name: 'Debounced' });
    sync.schedule();
    sync.schedule();
    await new Promise((r) => setTimeout(r, 40));
    expect(dir.writes.length).toBe(before + 1);
    sync.dispose();
  });

  it('asks again for permission after a browser restart, only from a click', async () => {
    const { dir, sync } = setup();
    await sync.choose();
    dir.permission = 'prompt';
    expect(await sync.status()).toMatchObject({ connected: true, needsPermission: true });
    // A scheduled sync never prompts.
    expect(await sync.syncIfAllowed()).toBeUndefined();
    dir.grantOnRequest = false;
    expect(await sync.syncNow()).toMatchObject({ needsPermission: true, error: expect.stringMatching(/Allow YapShelf/) });
    dir.grantOnRequest = true;
    expect((await sync.syncNow()).needsPermission).toBeUndefined();
  });

  it('reports write failures and a cancelled picker plainly', async () => {
    const { dir, sync } = setup();
    await sync.choose();
    dir.failWrites = true;
    expect((await sync.syncNow()).error).toBe('The disk is full, so the library file could not be written.');
    const cancelled = new FolderSync({
      repo: new Repository(new YapShelfDB(`sync-${Math.random()}`)),
      store: memorySyncStore(),
      pickDirectory: async () => {
        throw domError('AbortError');
      },
    });
    expect(await cancelled.choose()).toEqual({ connected: false });
    const unsupported = new FolderSync({ repo: new Repository(new YapShelfDB(`sync-${Math.random()}`)), store: memorySyncStore() });
    expect(await unsupported.choose()).toMatchObject({ connected: false, error: expect.stringMatching(/cannot write to a folder/) });
  });

  it('forgets the folder on disconnect', async () => {
    const { sync, store } = setup();
    await sync.choose();
    await sync.disconnect();
    expect(await store.getHandle()).toBeUndefined();
    expect(await sync.status()).toEqual({ connected: false });
  });

  it('keeps the handle and state in the host’s own settings database', async () => {
    const store = dexieSyncStore(new SyncSettingsDB(`settings-${Math.random()}`));
    expect(await store.getState()).toEqual({ appliedInbox: [] });
    await store.setState({ appliedInbox: [ID_A], lastSyncedAt: 3 });
    await store.setHandle({ kind: 'directory', name: 'plain-object' } as unknown as SyncDirectoryHandle);
    expect(await store.getState()).toMatchObject({ appliedInbox: [ID_A], lastSyncedAt: 3 });
    expect((await store.getHandle())?.name).toBe('plain-object');
    await store.clear();
    expect(await store.getHandle()).toBeUndefined();
  });

  it('syncs on start and again after a change to its own library, and stops cleanly', async () => {
    const { dir, repo, sync } = setup();
    await sync.choose();
    const before = dir.writes.length;
    const stop = sync.start({ pollMs: 60_000 });
    await new Promise((r) => setTimeout(r, 20));
    // Nothing changed since the last write, so the start-up sync does not rewrite the file.
    expect(dir.writes.length).toBe(before);
    await repo.createProject({ name: 'Changed while open' });
    await new Promise((r) => setTimeout(r, 60));
    expect(dir.writes.length).toBe(before + 1);
    expect(dir.library().projects.map((p) => p.name)).toEqual(['Changed while open']);

    // Changes to another database (here a second library) are ignored.
    const other = new Repository(new YapShelfDB(`other-${Math.random()}`));
    await other.createProject({ name: 'Elsewhere' });
    await new Promise((r) => setTimeout(r, 60));
    expect(dir.writes.length).toBe(before + 1);

    stop();
    await repo.createProject({ name: 'After stop' });
    await new Promise((r) => setTimeout(r, 60));
    expect(dir.writes.length).toBe(before + 1);
  });

  it('polls the folder for inbox entries only while the page is visible', async () => {
    const { dir, repo, sync } = setup();
    await sync.choose();
    let visible = false;
    dir.inbox([{ id: ID_A, at: 1, op: 'create_item', item: { type: 'idea', content: 'Polled in' } }]);
    const stop = sync.start({ pollMs: 15, isVisible: () => visible });
    // The start-up sync runs regardless of visibility.
    await new Promise((r) => setTimeout(r, 40));
    expect(await repo.listItems()).toHaveLength(1);
    dir.inbox([
      { id: ID_A, at: 1, op: 'create_item', item: { type: 'idea', content: 'Polled in' } },
      { id: ID_B, at: 2, op: 'create_item', item: { type: 'idea', content: 'Second' } },
    ]);
    await new Promise((r) => setTimeout(r, 50));
    expect(await repo.listItems()).toHaveLength(1);
    visible = true;
    await new Promise((r) => setTimeout(r, 50));
    expect(await repo.listItems()).toHaveLength(2);
    stop();
  });

  it('finds the browser’s folder picker only where it exists', () => {
    expect(browserDirectoryPicker({} as Window)).toBeUndefined();
    const calls: unknown[] = [];
    const win = { showDirectoryPicker: (o: unknown) => (calls.push(o), Promise.resolve(new FakeDir())) } as unknown as Window;
    const pick = browserDirectoryPicker(win);
    expect(pick).toBeTypeOf('function');
    void pick!();
    expect(calls).toEqual([{ id: 'yapshelf-mcp', mode: 'readwrite' }]);
  });
});
