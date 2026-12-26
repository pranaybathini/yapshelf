import { mkdir, symlink, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { LIBRARY_FILE } from '@yapshelf/core/inbox';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LibraryStore, parseLibraryFile } from '../src/library';
import { FolderError, resolveLibraryFolder } from '../src/paths';
import { EVENT_PROJECT, fixtureSnapshot, libraryFile, tempFolder, writeLibrary } from './fixture';

let dir: string;
let cleanup: () => Promise<void>;
beforeEach(async () => ({ dir, cleanup } = await tempFolder()));
afterEach(() => cleanup());

describe('library folder', () => {
  it('needs a folder that exists', async () => {
    await expect(resolveLibraryFolder(undefined)).rejects.toThrow(/--library/);
    await expect(resolveLibraryFolder(path.join(dir, 'nope'))).rejects.toThrow(/does not exist.*Settings → Backup folder/);
    await writeFile(path.join(dir, 'file.txt'), 'x');
    await expect(resolveLibraryFolder(path.join(dir, 'file.txt'))).rejects.toThrow(/is not a folder/);
  });

  it('explains how to create a missing library file', async () => {
    const store = new LibraryStore(await resolveLibraryFolder(dir));
    await expect(store.get()).rejects.toThrow(`There is no ${LIBRARY_FILE}`);
    await expect(store.get()).rejects.toThrow(/Open YapShelf → Settings → Backup folder and choose this folder/);
  });

  it('reads a link that stays inside the folder', async () => {
    await mkdir(path.join(dir, 'real'));
    const inner = await tempFolderInside(dir);
    await writeLibrary(inner, fixtureSnapshot());
    await symlink(path.join(inner, LIBRARY_FILE), path.join(dir, LIBRARY_FILE));
    const lib = await new LibraryStore(await resolveLibraryFolder(dir)).get();
    expect(lib.view.projectsById.has(EVENT_PROJECT)).toBe(true);
  });

  it('refuses a library file that links outside the folder', async () => {
    const outside = await tempFolder();
    try {
      await writeLibrary(outside.dir, fixtureSnapshot());
      await symlink(path.join(outside.dir, LIBRARY_FILE), path.join(dir, LIBRARY_FILE));
      const store = new LibraryStore(await resolveLibraryFolder(dir));
      await expect(store.get()).rejects.toThrow(/link to a file outside/);
    } finally {
      await outside.cleanup();
    }
  });

  it('refuses files over the size cap with a clear message', async () => {
    await writeLibrary(dir, fixtureSnapshot());
    const store = new LibraryStore(await resolveLibraryFolder(dir), 1024);
    await expect(store.get()).rejects.toThrow(/MB, more than the .* MB this server reads/);
  });

  it('validates with core: wrong format, newer version, bad JSON, invalid rows skipped', () => {
    expect(() => parseLibraryFile('{"format":"something"}')).toThrow(/not a YapShelf library file/);
    expect(() => parseLibraryFile('{"format":"yapshelf-backup","version":3}')).toThrow(/different version/);
    expect(() => parseLibraryFile('{"format":')).toThrow(FolderError);
    const file = libraryFile(fixtureSnapshot(), ['entry-applied-1', 7 as unknown as string]);
    (file.items as unknown[]).push({ id: 'x', junk: true });
    (file.conversations as unknown[]).push({ id: 'broken' });
    const lib = parseLibraryFile(JSON.stringify(file));
    expect(lib.skipped).toBe(2);
    expect([...lib.appliedInbox]).toEqual(['entry-applied-1']);
    expect(lib.index.search('zanzibar').total).toBeGreaterThan(0);
  });

  it('reads a file that a text editor saved with a byte order mark', () => {
    const file = JSON.stringify(libraryFile(fixtureSnapshot()));
    expect(parseLibraryFile('\uFEFF' + file).view.snapshot.conversations.length).toBe(parseLibraryFile(file).view.snapshot.conversations.length);
  });

  it('caches by file identity and reloads when the extension rewrites the file', async () => {
    const snapshot = fixtureSnapshot();
    await writeLibrary(dir, snapshot);
    const store = new LibraryStore(await resolveLibraryFolder(dir));
    const [a, b] = await Promise.all([store.get(), store.get()]);
    expect(a).toBe(b);
    expect(await store.get()).toBe(a);
    expect(store.loads).toBe(1);

    await writeLibrary(dir, { ...snapshot, projects: snapshot.projects.filter((p) => p.id !== EVENT_PROJECT) });
    // Same second on coarse file systems: force a different mtime.
    await utimes(path.join(dir, LIBRARY_FILE), new Date(), new Date(Date.now() + 5_000));
    const c = await store.get();
    expect(store.loads).toBe(2);
    expect(c.view.projectsById.has(EVENT_PROJECT)).toBe(false);
  });
});

async function tempFolderInside(parent: string): Promise<string> {
  const inner = path.join(parent, 'real');
  await mkdir(inner, { recursive: true });
  return inner;
}
