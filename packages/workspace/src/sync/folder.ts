import Dexie, { type ObservabilitySet } from 'dexie';
import type { Repository } from '@yapshelf/core/db';
import { makeBackup } from '@yapshelf/core/import/files';
import { applyInbox, INBOX_FILE, inboxFileSchema, LIBRARY_FILE, type LibraryFile } from '@yapshelf/core/inbox';
import type { FolderSyncController, FolderSyncStatus } from '../backend';
import type { FolderSyncState, SyncStore } from './store';

/*
 * Local folder sync for the YapShelf MCP server.
 *
 * Shared by every host (the extension's library page and the web workspace); it only uses
 * the File System Access API and IndexedDB, nothing specific to either host.
 *
 * The user picks a folder (File System Access API, from a click in the workspace).
 * Each sync:
 *   1. reads `yapshelf-inbox.json`, if the MCP server wrote one, and applies new entries
 *      through `applyInbox` (they arrive as *suggested* items, never approved);
 *   2. writes the whole library to `yapshelf-library.json` (a v2 backup plus the ids of
 *      the inbox entries it has applied, so the server can drop them).
 * Nothing is sent over the network. The folder handle is kept in a small IndexedDB
 * settings database (see store.ts); browsers ask again for permission after a restart,
 * which needs a click.
 */

// ---------------------------------------------------------------- the parts of the File System Access API we use

export interface SyncWritable {
  write(data: string): Promise<void>;
  close(): Promise<void>;
  abort?(): Promise<void>;
}

export interface SyncFileHandle {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<{ text(): Promise<string> }>;
  createWritable(): Promise<SyncWritable>;
  /** Renames the file in place (Chrome 110+ for local folders). */
  move?(newName: string): Promise<void>;
}

export type SyncPermission = 'granted' | 'denied' | 'prompt';

export interface SyncDirectoryHandle {
  readonly kind: 'directory';
  readonly name: string;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<SyncFileHandle>;
  removeEntry(name: string): Promise<void>;
  queryPermission?(descriptor: { mode: 'readwrite' }): Promise<SyncPermission>;
  requestPermission?(descriptor: { mode: 'readwrite' }): Promise<SyncPermission>;
}

/** Opens the browser's folder picker, or undefined when the browser has none. */
export function browserDirectoryPicker(win: Window = window): (() => Promise<SyncDirectoryHandle>) | undefined {
  // showDirectoryPicker is not in TypeScript's DOM types yet; its handle matches SyncDirectoryHandle.
  const picker = (win as unknown as { showDirectoryPicker?: (o: { id: string; mode: 'readwrite' }) => Promise<SyncDirectoryHandle> })
    .showDirectoryPicker;
  return picker ? () => picker.call(win, { id: 'yapshelf-mcp', mode: 'readwrite' }) : undefined;
}

// ---------------------------------------------------------------- file helpers

function errorName(error: unknown): string {
  return error && typeof error === 'object' && 'name' in error ? String((error as { name: unknown }).name) : '';
}

async function writeText(file: SyncFileHandle, text: string): Promise<void> {
  const writable = await file.createWritable();
  try {
    await writable.write(text);
    await writable.close();
  } catch (error) {
    await writable.abort?.().catch(() => {});
    throw error;
  }
}

/**
 * Writes a file so a reader never sees half of it: write a temporary file, then rename it
 * over the target when the browser can. Otherwise the target is overwritten directly
 * (Chrome still commits each write in one step when the stream closes).
 */
export async function writeFileAtomically(dir: SyncDirectoryHandle, name: string, text: string): Promise<void> {
  const tempName = `${name}.tmp`;
  const temp = await dir.getFileHandle(tempName, { create: true });
  await writeText(temp, text);
  if (typeof temp.move === 'function') {
    try {
      await temp.move(name);
      return;
    } catch {
      // Some browsers cannot rename over an existing file; fall back to overwriting.
    }
  }
  await writeText(await dir.getFileHandle(name, { create: true }), text);
  await dir.removeEntry(tempName).catch(() => {});
}

type InboxRead = { state: 'missing' } | { state: 'unreadable' } | { state: 'ok'; raw: unknown; ids: string[] };

async function readInbox(dir: SyncDirectoryHandle): Promise<InboxRead> {
  let text: string;
  try {
    text = await (await (await dir.getFileHandle(INBOX_FILE)).getFile()).text();
  } catch (error) {
    if (errorName(error) === 'NotFoundError') return { state: 'missing' };
    throw error;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    // Most likely the MCP server is writing it right now; try again next time.
    return { state: 'unreadable' };
  }
  const entries = raw && typeof raw === 'object' ? (raw as { entries?: unknown }).entries : undefined;
  const ids = Array.isArray(entries)
    ? entries.map((e) => (e && typeof e === 'object' ? (e as { id?: unknown }).id : undefined)).filter((id): id is string => typeof id === 'string')
    : [];
  return { state: 'ok', raw, ids };
}

// ---------------------------------------------------------------- the controller

export interface FolderSyncOptions {
  repo: Repository;
  store: SyncStore;
  /** The folder picker; undefined when the browser has no File System Access API. */
  pickDirectory?: () => Promise<SyncDirectoryHandle>;
  now?: () => number;
  /** Called after every successful write (the library counts it as a backup). */
  onSynced?: (at: number) => void;
  /** Wait after a change before syncing. */
  debounceMs?: number;
}

export interface AutoSyncOptions {
  /** How often to look at the folder for new inbox entries while the page is visible. */
  pollMs?: number;
  /** Tells whether the page is visible; polling skips hidden pages. */
  isVisible?: () => boolean;
}

export const FOLDER_POLL_MS = 60_000;

export const UNSUPPORTED_MESSAGE = 'This browser cannot write to a folder on your computer. Use Chrome, Edge or another Chromium browser.';
const PERMISSION_MESSAGE = 'Allow YapShelf to use the folder again: click Sync now.';

export class FolderSync implements FolderSyncController {
  private readonly now: () => number;
  private queue: Promise<unknown> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** The last library written, without its timestamp, so an unchanged library is not rewritten. */
  private lastWritten: string | undefined;

  constructor(private readonly options: FolderSyncOptions) {
    this.now = options.now ?? (() => Date.now());
  }

  get supported(): boolean {
    return !!this.options.pickDirectory;
  }

  async status(): Promise<FolderSyncStatus> {
    const handle = await this.options.store.getHandle();
    const state = await this.options.store.getState();
    if (!handle) return { connected: false, error: this.supported ? undefined : UNSUPPORTED_MESSAGE };
    const permission = await this.permission(handle, false);
    return {
      connected: true,
      folderName: handle.name,
      lastSyncedAt: state.lastSyncedAt,
      inboxApplied: state.inboxApplied,
      needsPermission: permission !== 'granted' || undefined,
      error: state.error,
    };
  }

  async choose(): Promise<FolderSyncStatus> {
    const pick = this.options.pickDirectory;
    if (!pick) return { connected: false, error: UNSUPPORTED_MESSAGE };
    let handle: SyncDirectoryHandle;
    try {
      handle = await pick();
    } catch (error) {
      // Closing the picker is not an error.
      if (errorName(error) === 'AbortError') return this.status();
      return { ...(await this.status()), error: 'That folder could not be opened. Choose another one.' };
    }
    if ((await this.permission(handle, true)) !== 'granted') {
      return { connected: false, error: 'YapShelf needs permission to edit files in that folder.' };
    }
    await this.options.store.clear();
    await this.options.store.setHandle(handle);
    this.lastWritten = undefined;
    return this.enqueue(() => this.run(handle, true));
  }

  async syncNow(): Promise<FolderSyncStatus> {
    const handle = await this.options.store.getHandle();
    if (!handle) return this.status();
    // Called from a click, so the browser may show its permission prompt here.
    if ((await this.permission(handle, true)) !== 'granted') return { ...(await this.status()), error: PERMISSION_MESSAGE };
    return this.enqueue(() => this.run(handle, true));
  }

  async disconnect(): Promise<void> {
    clearTimeout(this.timer);
    this.lastWritten = undefined;
    await this.options.store.clear();
  }

  /**
   * Syncs soon after a change, without asking for anything: if the browser no longer
   * allows the folder, nothing happens until the user clicks Sync now.
   */
  schedule(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.syncIfAllowed(), this.options.debounceMs ?? 1_500);
  }

  /** Syncs when a folder is connected and allowed; never prompts. Unchanged libraries are not rewritten. */
  async syncIfAllowed(): Promise<FolderSyncStatus | undefined> {
    const handle = await this.options.store.getHandle();
    if (!handle || (await this.permission(handle, false)) !== 'granted') return undefined;
    return this.enqueue(() => this.run(handle, false));
  }

  /**
   * Keeps the folder in step while a workspace is open: syncs once now, again shortly after
   * any change to the library database (made in this page or another one of the same
   * origin), and every `pollMs` so inbox entries from the MCP server arrive. Never prompts.
   * Returns a function that stops it.
   */
  start(options: AutoSyncOptions = {}): () => void {
    const prefix = `idb://${this.options.repo.database.name}/`;
    const visible = options.isVisible ?? (() => typeof document === 'undefined' || document.visibilityState === 'visible');
    const onMutated = (parts: ObservabilitySet) => {
      if (Object.keys(parts).some((key) => key.startsWith(prefix))) this.schedule();
    };
    Dexie.on('storagemutated', onMutated);
    void this.syncIfAllowed().catch(() => {});
    const poll = setInterval(() => {
      if (visible()) void this.syncIfAllowed().catch(() => {});
    }, options.pollMs ?? FOLDER_POLL_MS);
    return () => {
      Dexie.on.storagemutated.unsubscribe(onMutated);
      clearInterval(poll);
      this.dispose();
    };
  }

  dispose(): void {
    clearTimeout(this.timer);
  }

  private enqueue(job: () => Promise<FolderSyncStatus>): Promise<FolderSyncStatus> {
    const next = this.queue.then(job, job);
    this.queue = next.catch(() => {});
    return next;
  }

  private async permission(handle: SyncDirectoryHandle, ask: boolean): Promise<SyncPermission> {
    try {
      const mode = { mode: 'readwrite' } as const;
      const current = handle.queryPermission ? await handle.queryPermission(mode) : 'granted';
      if (current === 'granted' || !ask || !handle.requestPermission) return current;
      return await handle.requestPermission(mode);
    } catch {
      return 'denied';
    }
  }

  private async run(dir: SyncDirectoryHandle, force: boolean): Promise<FolderSyncStatus> {
    const { repo, store } = this.options;
    const previous = await store.getState();
    const next: FolderSyncState = { ...previous, error: undefined };
    try {
      const inbox = await readInbox(dir);
      const already = new Set(previous.appliedInbox);
      let merged = 0;
      if (inbox.state === 'ok') {
        const result = await applyInbox(repo, inbox.raw, already);
        const rejected = new Set(result.rejected.map((r) => r.id).filter((id): id is string => !!id));
        merged = result.applied.filter((id) => !rejected.has(id)).length;
        const handled = new Set([...already, ...result.applied]);
        // Keep only ids still in the inbox: once the server drops an entry we can forget it.
        next.appliedInbox = inbox.ids.filter((id) => handled.has(id));
        if (!inboxFileSchema.safeParse(inbox.raw).success) next.error = 'The MCP inbox file is not in a format YapShelf understands, so it was skipped.';
      } else if (inbox.state === 'missing') {
        next.appliedInbox = [];
      } else {
        next.error = 'The MCP inbox file could not be read. It will be tried again on the next sync.';
      }

      const file: LibraryFile = { ...makeBackup(await repo.snapshot(), new Date(this.now())), appliedInbox: next.appliedInbox };
      const body = JSON.stringify({ ...file, exportedAt: '' });
      if (force || merged > 0 || body !== this.lastWritten) {
        await writeFileAtomically(dir, LIBRARY_FILE, JSON.stringify(file));
        this.lastWritten = body;
        next.lastSyncedAt = this.now();
        this.options.onSynced?.(next.lastSyncedAt);
      }
      next.inboxApplied = merged;
    } catch (error) {
      const name = errorName(error);
      next.error =
        name === 'NotAllowedError' || name === 'SecurityError'
          ? PERMISSION_MESSAGE
          : name === 'NotFoundError'
            ? 'The folder was moved or deleted. Choose it again.'
            : name === 'QuotaExceededError'
              ? 'The disk is full, so the library file could not be written.'
              : 'Syncing to the folder failed. Try again.';
    }
    await store.setState(next);
    return this.status();
  }
}
