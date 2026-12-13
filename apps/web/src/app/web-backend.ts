import { Repository, YapShelfDB } from '@yapshelf/core/db';
import type { WorkspaceBackend } from '@yapshelf/workspace/backend';

/**
 * The web app's own IndexedDB database. It is separate from the extension's (`threadkeep`):
 * browsers isolate storage by origin, so the two could never share one anyway.
 */
export const WEB_DB_NAME = 'yapshelf-web';

export function openWebDatabase(): YapShelfDB {
  return new YapShelfDB(WEB_DB_NAME);
}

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
}

/**
 * The workspace backend for the web app. Folder sync is not offered here yet: the folder
 * controller is built in the extension workstream and can be shared later, so
 * `capabilities.folderSync` stays false and `folderSync` undefined until then.
 */
export function createWebBackend(opts: WebBackendOptions = {}): WorkspaceBackend {
  const env = opts.env ?? browserEnv();
  const repo = new Repository(opts.db ?? openWebDatabase());
  const revokeAfterMs = opts.revokeAfterMs ?? 10_000;
  return {
    repo,
    platform: 'web',
    capabilities: { captureTabs: false, folderSync: false },
    folderSync: undefined,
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
