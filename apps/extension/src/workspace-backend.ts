import { browser } from 'wxt/browser';
import { Repository } from '@yapshelf/core/db';
import { providerForUrl } from '@yapshelf/core/hosts';
import { IMAGE_HOSTS } from '@yapshelf/core/images';
import { discardSafetyCopy, readSafetyCopy } from '@yapshelf/core/safety-copy';
import type { ImportResult } from '@yapshelf/core/import/files';
import { safeHttpsUrl } from '@yapshelf/core/schema';
import type { WorkspaceBackend } from '@yapshelf/workspace/backend';
import { noteBackup } from '@yapshelf/workspace/data/actions';
import { browserDirectoryPicker, FolderSync, type SyncDirectoryHandle } from '@yapshelf/workspace/sync/folder';
import { dexieSyncStore, SyncSettingsDB, type SyncStore } from '@yapshelf/workspace/sync/store';
import { liveMessageUrl } from './highlights/live-link';
import { downloadBytes } from './ui/format';
import { parseImportBytes } from './ui/importFile';
import { recordBackup, type StorageArea } from './ui/prefs';

/**
 * The extension's own settings database. Earlier versions kept the MCP sync folder here,
 * under the same keys the shared store uses, so a connected folder survives the update.
 */
export const EXTENSION_SETTINGS_DB_NAME = 'yapshelf-extension';

/** Where chat images live. Asked for only when someone exports a chat with its images. */
export const IMAGE_ORIGINS = ['https://images.openai.com/*', 'https://chatgpt.com/*', 'https://claude.ai/*'];
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

/** Only https links to the supported chat sites, the ones conversations come from. */
export function providerLink(url: string): string | undefined {
  const safe = safeHttpsUrl(url);
  return safe && providerForUrl(new URL(safe)) ? safe : undefined;
}

export interface ExtensionBackendOptions {
  repo?: Repository;
  /** Where the backup time is kept for the popup's reminder. Default: chrome.storage.local. */
  storage?: StorageArea;
  /** Opens a tab. Default: browser.tabs.create. */
  openTab?: (url: string) => void;
  /** The folder picker for MCP sync. Default: the browser's own; `null` turns folder sync off. */
  pickDirectory?: (() => Promise<SyncDirectoryHandle>) | null;
  syncStore?: SyncStore;
  /** How import files are parsed. Default: in a Web Worker. */
  parse?: (bytes: Uint8Array, fileName: string) => Promise<ImportResult>;
}

/** The extension backend, with the shared folder sync controller when the browser supports it. */
export interface ExtensionBackend extends WorkspaceBackend {
  folderSync?: FolderSync;
}

/**
 * The extension's host for the shared workspace UI, mounted by the library page. Everything
 * platform-specific the workspace needs comes through here.
 */
export function createExtensionBackend(options: ExtensionBackendOptions = {}): ExtensionBackend {
  const repo = options.repo ?? new Repository();
  const storage = options.storage ?? browser.storage.local;
  const openTab = options.openTab ?? ((url: string) => void browser.tabs.create({ url }));
  const onBackup = (at: number) => void recordBackup(storage, at).catch(() => {});
  const pickDirectory =
    options.pickDirectory === null ? undefined : (options.pickDirectory ?? (typeof window === 'undefined' ? undefined : browserDirectoryPicker(window)));
  const folderSync = pickDirectory
    ? new FolderSync({
        repo,
        store: options.syncStore ?? dexieSyncStore(new SyncSettingsDB(EXTENSION_SETTINGS_DB_NAME)),
        pickDirectory,
        // A write to the folder is a full copy of the library, so it counts as a backup.
        onSynced: (at) => noteBackup(at, { onBackup }),
      })
    : undefined;
  return {
    repo,
    platform: 'extension',
    capabilities: { captureTabs: true, folderSync: !!folderSync },
    folderSync,
    openExternal(url) {
      const safe = providerLink(url);
      if (safe) openTab(safe);
    },
    download(bytes, fileName, mime) {
      downloadBytes(bytes, fileName, mime);
    },
    copy(text) {
      return navigator.clipboard.writeText(text);
    },
    async requestImageAccess() {
      try {
        if (await browser.permissions.contains({ origins: IMAGE_ORIGINS })) return true;
        return await browser.permissions.request({ origins: IMAGE_ORIGINS });
      } catch {
        return false;
      }
    },
    getSafetyCopy: () => readSafetyCopy(),
    discardSafetyCopy: () => discardSafetyCopy(),
    async getImage(conversationId, url) {
      const stored = await repo.getImage(conversationId, url);
      return stored ? { bytes: stored.bytes, type: stored.type } : null;
    },
    async fetchImage(url) {
      const u = new URL(url);
      if (u.protocol !== 'https:' || !IMAGE_HOSTS.has(u.hostname)) return null;
      const res = await fetch(u, { credentials: 'include', referrerPolicy: 'no-referrer' });
      const type = res.headers.get('content-type') ?? '';
      if (!res.ok || !type.startsWith('image/')) return null;
      const bytes = new Uint8Array(await res.arrayBuffer());
      return bytes.length > MAX_IMAGE_BYTES ? null : { bytes, type };
    },
    parseImport: options.parse ?? parseImportBytes,
    onBackup,
    liveMessageUrl(conversation, messageId) {
      const base = conversation.url ? providerLink(conversation.url) : undefined;
      return base ? liveMessageUrl(base, messageId) : undefined;
    },
  };
}
