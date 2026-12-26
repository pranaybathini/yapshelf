import { YapShelfDB, Repository } from '@yapshelf/core/db';
import type { Conversation } from '@yapshelf/core/schema';
import { importFromJson } from '@yapshelf/core/import/files';
import { claudeExport } from '@yapshelf/core/testing/data';
import { parseHash } from '@yapshelf/workspace/router';
import { memorySyncStore } from '@yapshelf/workspace/sync/store';
import type { SyncDirectoryHandle } from '@yapshelf/workspace/sync/folder';
import { liveMessageUrl } from '../../src/highlights/live-link';
import { conversationHash, libraryHash, SETTINGS_HASH, translateLegacyHash } from '../../src/ui/library-routes';
import { PREF_KEYS, type StorageArea } from '../../src/ui/prefs';
import { EXTENSION_SETTINGS_DB_NAME } from '../../src/core/folder-copy'
import { createExtensionBackend, providerLink } from '../../src/workspace-backend';

function memoryArea(): StorageArea & { data: Record<string, unknown> } {
  const data: Record<string, unknown> = {};
  return {
    data,
    get: async (keys) => Object.fromEntries(keys.filter((k) => k in data).map((k) => [k, data[k]])),
    set: async (items) => void Object.assign(data, items),
  };
}

function backend(extra: Parameters<typeof createExtensionBackend>[0] = {}) {
  const opened: string[] = [];
  const storage = memoryArea();
  const b = createExtensionBackend({
    repo: new Repository(new YapShelfDB(`ext-host-${Math.random()}`)),
    storage,
    openTab: (url) => void opened.push(url),
    pickDirectory: null,
    ...extra,
  });
  return { backend: b, opened, storage };
}

describe('library routes', () => {
  it('builds workspace addresses the workspace router understands', () => {
    expect(parseHash(conversationHash('claude:a/b c'))).toEqual({ name: 'conversations', id: 'claude:a/b c', messageId: undefined });
    expect(parseHash(conversationHash('claude:x', 'm 1'))).toEqual({ name: 'conversations', id: 'claude:x', messageId: 'm 1' });
    expect(parseHash(SETTINGS_HASH)).toEqual({ name: 'settings' });
    expect(libraryHash({ name: 'knowledge', queue: true })).toBe('#/knowledge/review');
  });

  it('upgrades the old library’s addresses so existing links keep working', () => {
    const old = `#/c/${encodeURIComponent('chatgpt:abc-1')}`;
    expect(parseHash(translateLegacyHash(old)!)).toEqual({ name: 'conversations', id: 'chatgpt:abc-1', messageId: undefined });
    const withMessage = `#/c/${encodeURIComponent('claude:x y')}/m/${encodeURIComponent('msg/2')}`;
    expect(parseHash(translateLegacyHash(withMessage)!)).toEqual({ name: 'conversations', id: 'claude:x y', messageId: 'msg/2' });
    // Not old addresses: left alone.
    for (const hash of ['', '#/', '#/settings', '#/conversations/x', '#/projects', '#/c/', '#yapshelf-msg=1']) {
      expect(translateLegacyHash(hash)).toBeNull();
    }
    // A damaged old link opens the list instead of failing.
    expect(translateLegacyHash('#/c/%E0%A4%A')).toBe('#/conversations');
  });
});

describe('loading the web pictures of a saved chat', () => {
  const web = (n: number) => `https://images.openai.com/static-rsc-4/${n}?purpose=inline`;
  const png = new Uint8Array([137, 80, 78, 71, 9, 9]);
  const chat: Conversation = {
    id: 'chatgpt:c1', provider: 'chatgpt', sourceId: 'c1', kind: 'conversation', title: 'Maps', savedAt: 1, capturedVia: 'page-dom', schemaVersion: 1,
    messages: [{ id: 'a', role: 'assistant', content: `![one](${web(1)}) ![two](${web(2)}) ![x](https://evil.example/x.png)` }],
  };
  const answer = (ok: boolean) =>
    ({ ok, headers: new Headers({ 'content-type': 'image/png' }), arrayBuffer: async () => png.buffer }) as unknown as Response;

  it('asks first, then downloads only the missing web pictures without cookies and keeps them', async () => {
    const request = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => answer(String(url) === web(1)));
    try {
      let allowed = false;
      const { backend: b } = backend({ askForPictures: async () => allowed });
      await b.repo.save([chat]);
      expect(await b.loadPictures!(chat)).toBeNull();
      expect(request).not.toHaveBeenCalled();

      allowed = true;
      expect(await b.loadPictures!(chat)).toEqual({ loaded: 1, failed: 1 });
      expect(request.mock.calls.map(([url]) => url)).toEqual([web(1), web(2)]);
      expect(request).toHaveBeenCalledWith(web(1), expect.objectContaining({ credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' }));
      expect((await b.getImage!(chat.id, web(1)))?.bytes).toEqual(png);

      request.mockClear();
      request.mockImplementation(async () => answer(true));
      expect(await b.loadPictures!(chat)).toEqual({ loaded: 1, failed: 0 });
      expect(request.mock.calls.map(([url]) => url)).toEqual([web(2)]);
    } finally {
      request.mockRestore();
    }
  });
});

describe('extension workspace backend', () => {
  it('is the extension platform, with tab capture, and folder sync only where a folder can be picked', () => {
    const { backend: without } = backend();
    expect(without.platform).toBe('extension');
    expect(without.capabilities).toEqual({ captureTabs: true, folderSync: false });
    const { backend: withSync } = backend({ pickDirectory: async () => ({}) as SyncDirectoryHandle, syncStore: memorySyncStore() });
    expect(withSync.capabilities.folderSync).toBe(true);
    expect(withSync.folderSync).toBeDefined();
    expect(EXTENSION_SETTINGS_DB_NAME).toBe('yapshelf-extension');
  });

  it('opens only https links to the supported chat sites', () => {
    const { backend: b, opened } = backend();
    b.openExternal('https://claude.ai/chat/abc');
    b.openExternal('https://chatgpt.com/c/1#yapshelf-msg=m1');
    b.openExternal('https://example.com/');
    b.openExternal('http://claude.ai/chat/abc');
    b.openExternal('javascript:alert(1)');
    expect(opened).toEqual(['https://claude.ai/chat/abc', 'https://chatgpt.com/c/1#yapshelf-msg=m1']);
    expect(providerLink('https://evil.example/claude.ai')).toBeUndefined();
  });

  it('links to a message on the live site only for provider conversations', () => {
    const { backend: b } = backend();
    const [c] = importFromJson(claudeExport, 1).conversations;
    const url = b.liveMessageUrl!(c!, 'm 1');
    expect(url).toBe(liveMessageUrl(c!.url!, 'm 1'));
    expect(url).toMatch(/#yapshelf-msg=m%201$/);
    expect(b.liveMessageUrl!({ ...c!, url: undefined }, 'm')).toBeUndefined();
    expect(b.liveMessageUrl!({ ...c!, url: 'https://example.com/x' }, 'm')).toBeUndefined();
  });

  it('records backups for the popup’s reminder', async () => {
    const { backend: b, storage } = backend();
    b.onBackup!(1234);
    await vi.waitFor(() => expect(storage.data[PREF_KEYS.lastBackupAt]).toBe(1234));
  });

  it('parses imports with the parser it was given', async () => {
    const calls: string[] = [];
    const { backend: b } = backend({
      parse: async (bytes, name) => {
        calls.push(name);
        return importFromJson(JSON.parse(new TextDecoder().decode(bytes)) as unknown, 5);
      },
    });
    const result = await b.parseImport!(new TextEncoder().encode(JSON.stringify(claudeExport)), 'conversations.json');
    expect(result.conversations.length).toBeGreaterThan(0);
    expect(calls).toEqual(['conversations.json']);
  });
});
