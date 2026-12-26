import { Repository, YapShelfDB } from '@yapshelf/core/db';
import { discardSafetyCopy, readSafetyCopy, safetyNameFor } from '@yapshelf/core/safety-copy';
import type { WorkspaceBackend } from '@yapshelf/workspace/backend';
import { noteBackup } from '@yapshelf/workspace/data/actions';
import { browserDirectoryPicker, browserFolderWindow, FolderSync, type SyncDirectoryHandle } from '@yapshelf/workspace/sync/folder';
import { dexieSyncStore, SyncSettingsDB, type SyncStore } from '@yapshelf/workspace/sync/store';
import { parseInWorker, type Parser } from './importer';

/**
 * The web app's own IndexedDB database. It is separate from the extension's (`threadkeep`):
 * browsers isolate storage by origin, so the two could never share one anyway.
 */
export const WEB_DB_NAME = 'yapshelf-web';

export function openWebDatabase(): YapShelfDB {
  return new YapShelfDB(WEB_DB_NAME);
}

/** Where the web app keeps the folder picked for MCP sync, apart from the library. */
export const WEB_SETTINGS_DB_NAME = 'yapshelf-web-settings';

/** The browser APIs the backend uses, injectable for tests. */
export interface BrowserEnv {
  open(url: string, target: string, features: string): unknown;
  writeClipboard?: (text: string) => Promise<void>;
  createObjectURL(blob: Blob): string;
  revokeObjectURL(url: string): void;
  /** Clicks a temporary download link. */
  clickDownload(href: string, fileName: string): void;
}

export function browserEnv(): BrowserEnv {
  return {
    open: (url, target, features) => window.open(url, target, features),
    writeClipboard: navigator.clipboard ? (text) => navigator.clipboard.writeText(text) : undefined,
    createObjectURL: (blob) => URL.createObjectURL(blob),
    revokeObjectURL: (url) => URL.revokeObjectURL(url),
    clickDownload: (href, fileName) => {
      const a = document.createElement('a');
      a.href = href;
      a.download = fileName;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.append(a);
      a.click();
      a.remove();
    },
  };
}

/** True when this browser could mirror the library to a folder (File System Access API). */
export function supportsFolderPicker(scope: object = globalThis): boolean {
  return 'showDirectoryPicker' in scope;
}

/** Only https links leave the app, so a stored link can never run script or open a local file. */
export function safeExternalUrl(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

/** Keeps a download's name to a plain file name. */
export function safeFileName(name: string): string {
  const printable = Array.from(name, (ch) => (ch.charCodeAt(0) < 32 ? '-' : ch)).join('');
  const cleaned = printable.replace(/[\\/:*?"<>|]+/g, '-').replace(/-{2,}/g, '-').replace(/^[.\s-]+/, '').trim();
  return cleaned.slice(0, 180) || 'yapshelf-download';
}

export interface WebBackendOptions {
  db?: YapShelfDB;
  env?: BrowserEnv;
  /** How long a download's object URL stays alive after the click. */
  revokeAfterMs?: number;
  /**
   * The folder picker for MCP sync. Default: the browser's own (File System Access API),
   * when it has one. `null` turns folder sync off.
   */
  pickDirectory?: (() => Promise<SyncDirectoryHandle>) | null;
  /** Where the picked folder is remembered. Default: the `yapshelf-web-settings` database. */
  syncStore?: SyncStore;
  /** How import files are parsed. Default: in a Web Worker. */
  parse?: Parser;
}

/** The web backend, with the shared folder sync controller when the browser supports it. */
export interface WebBackend extends WorkspaceBackend {
  folderSync?: FolderSync;
}

function defaultPicker(): (() => Promise<SyncDirectoryHandle>) | undefined {
  return typeof window !== 'undefined' && supportsFolderPicker(window) ? browserDirectoryPicker(window) : undefined;
}

/**
 * The workspace backend for the web app. Folder sync is offered where the browser has the
 * File System Access API (Chrome, Edge and other Chromium browsers); elsewhere
 * `capabilities.folderSync` is false and the workspace explains that it is unavailable.
 */
export function createWebBackend(opts: WebBackendOptions = {}): WebBackend {
  const env = opts.env ?? browserEnv();
  const repo = new Repository(opts.db ?? openWebDatabase());
  const revokeAfterMs = opts.revokeAfterMs ?? 10_000;
  const parse = opts.parse ?? parseInWorker;
  const pickDirectory = opts.pickDirectory === null ? undefined : (opts.pickDirectory ?? defaultPicker());
  const folderSync = pickDirectory
    ? new FolderSync({
        repo,
        store: opts.syncStore ?? dexieSyncStore(new SyncSettingsDB(WEB_SETTINGS_DB_NAME)),
        pickDirectory,
        showDirectory: typeof window === 'undefined' ? undefined : browserFolderWindow(window),
        // A write to the folder is a full copy of the library, so it counts as a backup.
        onSynced: (at) => noteBackup(at),
      })
    : undefined;
  return {
    repo,
    platform: 'web',
    capabilities: { captureTabs: false, folderSync: !!folderSync },
    folderSync,
    getSafetyCopy: () => readSafetyCopy(safetyNameFor(repo.database.name)),
    discardSafetyCopy: () => discardSafetyCopy(safetyNameFor(repo.database.name)),
    getImage: (id, url) => repo.getImage(id, url),
    parseImport(bytes, fileName) {
      // The worker takes ownership of the buffer, so it gets its own copy.
      return parse(bytes.slice().buffer, fileName, Date.now());
    },
    openExternal(url) {
      const safe = safeExternalUrl(url);
      if (!safe) return;
      env.open(safe, '_blank', 'noopener,noreferrer');
    },
    download(bytes, fileName, mime) {
      // Copy into a fresh ArrayBuffer-backed view so Blob accepts any Uint8Array.
      const part: BlobPart = typeof bytes === 'string' ? bytes : new Uint8Array(bytes);
      const href = env.createObjectURL(new Blob([part], { type: mime }));
      env.clickDownload(href, safeFileName(fileName));
      setTimeout(() => env.revokeObjectURL(href), revokeAfterMs);
    },
    async copy(text) {
      if (!env.writeClipboard) throw new Error('This browser does not allow copying from this page.');
      await env.writeClipboard(text);
    },
  };
}
