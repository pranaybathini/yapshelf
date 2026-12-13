import { YapShelfDB } from '@yapshelf/core/db';
import {
  createWebBackend,
  openWebDatabase,
  safeExternalUrl,
  safeFileName,
  supportsFolderPicker,
  WEB_DB_NAME,
  type BrowserEnv,
} from '../../src/app/web-backend';

function fakeEnv(overrides: Partial<BrowserEnv> = {}) {
  const calls = {
    open: [] as [string, string, string][],
    clicks: [] as [string, string][],
    revoked: [] as string[],
    blobs: [] as Blob[],
    copied: [] as string[],
  };
  const env: BrowserEnv = {
    open: (url, target, features) => calls.open.push([url, target, features]),
    writeClipboard: async (text) => {
      calls.copied.push(text);
    },
    createObjectURL: (blob) => {
      calls.blobs.push(blob);
      return `blob:test/${calls.blobs.length}`;
    },
    revokeObjectURL: (url) => calls.revoked.push(url),
    clickDownload: (href, name) => calls.clicks.push([href, name]),
    ...overrides,
  };
  return { env, calls };
}

describe('web backend', () => {
  it('uses its own database, separate from the extension', () => {
    expect(WEB_DB_NAME).toBe('yapshelf-web');
    const db = openWebDatabase();
    expect(db.name).toBe('yapshelf-web');
    expect(db.name).not.toBe(new YapShelfDB().name);
    const backend = createWebBackend({ env: fakeEnv().env });
    expect(backend.repo.database.name).toBe('yapshelf-web');
  });

  it('declares a web platform without tab capture or folder sync', () => {
    const backend = createWebBackend({ db: new YapShelfDB('wb-caps'), env: fakeEnv().env });
    expect(backend.platform).toBe('web');
    expect(backend.capabilities).toEqual({ captureTabs: false, folderSync: false });
    expect(backend.folderSync).toBeUndefined();
  });

  it('opens only https links, in a new tab without an opener', () => {
    const { env, calls } = fakeEnv();
    const backend = createWebBackend({ db: new YapShelfDB('wb-open'), env });
    backend.openExternal('https://claude.ai/chat/abc');
    backend.openExternal('javascript:alert(1)');
    backend.openExternal('http://example.com');
    backend.openExternal('not a url');
    expect(calls.open).toEqual([['https://claude.ai/chat/abc', '_blank', 'noopener,noreferrer']]);
  });

  it('downloads through a blob link and frees it afterwards', async () => {
    vi.useFakeTimers();
    try {
      const { env, calls } = fakeEnv();
      const backend = createWebBackend({ db: new YapShelfDB('wb-dl'), env, revokeAfterMs: 500 });
      backend.download(new Uint8Array([1, 2, 3]), '../evil/name?.zip', 'application/zip');
      backend.download('# Hello', 'note.md', 'text/markdown');
      expect(calls.clicks).toEqual([
        ['blob:test/1', 'evil-name-.zip'],
        ['blob:test/2', 'note.md'],
      ]);
      expect(calls.blobs[0]!.type).toBe('application/zip');
      expect(new Uint8Array(await calls.blobs[0]!.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
      expect(await calls.blobs[1]!.text()).toBe('# Hello');
      expect(calls.revoked).toEqual([]);
      vi.advanceTimersByTime(500);
      expect(calls.revoked).toEqual(['blob:test/1', 'blob:test/2']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('copies through the clipboard, and says so when it cannot', async () => {
    const { env, calls } = fakeEnv();
    await createWebBackend({ db: new YapShelfDB('wb-copy'), env }).copy('hello');
    expect(calls.copied).toEqual(['hello']);
    const none = fakeEnv({ writeClipboard: undefined }).env;
    await expect(createWebBackend({ db: new YapShelfDB('wb-copy2'), env: none }).copy('x')).rejects.toThrow(/copying/);
  });

  it('cleans file names and urls', () => {
    expect(safeFileName('  ')).toBe('yapshelf-download');
    expect(safeFileName('...hidden')).toBe('hidden');
    expect(safeFileName('a/b\\c:d.md')).toBe('a-b-c-d.md');
    expect(safeExternalUrl('https://chatgpt.com/c/1')).toBe('https://chatgpt.com/c/1');
    expect(safeExternalUrl('data:text/html,hi')).toBeUndefined();
  });

  it('detects folder picker support', () => {
    expect(supportsFolderPicker({})).toBe(false);
    expect(supportsFolderPicker({ showDirectoryPicker: () => undefined })).toBe(true);
  });
});
