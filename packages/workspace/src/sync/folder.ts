import Dexie, { type ObservabilitySet } from 'dexie';
import type { Repository } from '@yapshelf/core/db';
import { importFromJson, makeBackup, type ImportResult } from '@yapshelf/core/import/files';
import { undoChange } from '@yapshelf/core/ai-changes';
import { applyInbox, INBOX_FILE, inboxFileSchema, LIBRARY_FILE, type LibraryFile } from '@yapshelf/core/inbox';
import { mergeBackup, PICTURE_FOLDER, pictureFile, pictureKey, restorePictures } from '@yapshelf/core/restore';
import { readStudio } from '@yapshelf/core/studio';
import type { FolderSyncController, FolderSyncStatus, RestoredFromFolder } from '../backend';
import type { FolderSyncState, SyncStore } from './store';

/*
 * A copy of the library in a folder on this computer. Browsers erase an extension's storage when it
 * is removed, so this copy is what a library comes back from after a reinstall. The YapShelf MCP
 * server reads the same file.
 *
 * Shared by every host (the extension's library page and the web workspace); it only uses
 * the File System Access API and IndexedDB, nothing specific to either host.
 *
 * The user picks a folder (File System Access API, from a click in the workspace). A library that
 * is already in it is merged into this one first, and only then is anything written. A file that
 * cannot be read is never written over.
 * Each sync:
 *   1. reads `yapshelf-inbox.json`, if the MCP server wrote one, and applies new entries
 *      through `applyInbox` (they arrive as *suggested* items, never approved);
 *   2. writes the whole library to `yapshelf-library.json` (a v2 backup plus the ids of
 *      the inbox entries it has applied, so the server can drop them);
 *   3. writes pictures that are not in `yapshelf-pictures/` yet, and takes away those of chats that
 *      were deleted here. Other files in the folder are never touched.
 * Nothing is sent over the network. The folder handle is kept in a small IndexedDB
 * settings database (see store.ts); browsers ask again for permission after a restart,
 * which needs a click.
 */

// ---------------------------------------------------------------- the parts of the File System Access API we use

export interface SyncWritable {
  write(data: string | Uint8Array<ArrayBuffer>): Promise<void>;
  close(): Promise<void>;
  abort?(): Promise<void>;
}

export interface SyncFileHandle {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<{ text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer> }>;
  createWritable(): Promise<SyncWritable>;
  /** Renames the file in place (Chrome 110+ for local folders). */
  move?(newName: string): Promise<void>;
}

export type SyncPermission = 'granted' | 'denied' | 'prompt';

export interface SyncDirectoryHandle {
  readonly kind: 'directory';
  readonly name: string;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<SyncFileHandle>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<SyncDirectoryHandle>;
  keys(): AsyncIterable<string>;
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

/**
 * Opens the browser's window for files in a folder: the only way it has to show where a folder is,
 * as it never tells its path. What is chosen in it is not read.
 */
export function browserFolderWindow(win: Window = window): ((dir: SyncDirectoryHandle) => Promise<unknown>) | undefined {
  const picker = (win as unknown as { showOpenFilePicker?: (o: { startIn: SyncDirectoryHandle }) => Promise<unknown> }).showOpenFilePicker;
  return picker ? (dir) => picker.call(win, { startIn: dir }) : undefined;
}

// ---------------------------------------------------------------- file helpers

function errorName(error: unknown): string {
  return error && typeof error === 'object' && 'name' in error ? String((error as { name: unknown }).name) : '';
}

async function writeFile(file: SyncFileHandle, data: string | Uint8Array): Promise<void> {
  const writable = await file.createWritable();
  try {
    await writable.write(typeof data === 'string' ? data : new Uint8Array(data));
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
  await writeFile(temp, text);
  if (typeof temp.move === 'function') {
    try {
      await temp.move(name);
      return;
    } catch {
      // Some browsers cannot rename over an existing file; fall back to overwriting.
    }
  }
  await writeFile(await dir.getFileHandle(name, { create: true }), text);
  await dir.removeEntry(tempName).catch(() => {});
}

/** The library file of a folder as text. Undefined when there is none, or an empty one from a write that never finished. */
async function readLibraryText(dir: SyncDirectoryHandle): Promise<string | undefined> {
  try {
    return (await (await (await dir.getFileHandle(LIBRARY_FILE)).getFile()).text()).trim() || undefined;
  } catch (error) {
    if (errorName(error) === 'NotFoundError') return undefined;
    throw error;
  }
}

/** Reads a library file. Throws with a reason when it is not one this version can bring back. */
function parseLibrary(text: string): { library: ImportResult; appliedInbox: string[] } {
  const raw: unknown = JSON.parse(text);
  const library = importFromJson(raw);
  if (library.kind !== 'backup') throw new Error('It is not a YapShelf library.');
  const applied = (raw as { appliedInbox?: unknown }).appliedInbox;
  return { library, appliedInbox: Array.isArray(applied) ? applied.filter((id): id is string => typeof id === 'string') : [] };
}

/** The picture files of a folder, or undefined when it has no place for them yet. */
async function pictureFolder(dir: SyncDirectoryHandle, create: boolean): Promise<{ folder: SyncDirectoryHandle; names: Set<string> } | undefined> {
  try {
    const folder = await dir.getDirectoryHandle(PICTURE_FOLDER, { create });
    const names = new Set<string>();
    for await (const name of folder.keys()) names.add(name);
    return { folder, names };
  } catch (error) {
    if (errorName(error) === 'NotFoundError') return undefined;
    throw error;
  }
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

/** What a folder that already had a library gave, and what this library now looks after in it. */
interface BroughtBack {
  restored?: RestoredFromFolder;
  appliedInbox: string[];
  pictures: string[];
}

export interface FolderSyncOptions {
  repo: Repository;
  store: SyncStore;
  /** The folder picker; undefined when the browser has no File System Access API. */
  pickDirectory?: () => Promise<SyncDirectoryHandle>;
  /** Shows a folder to the person; undefined when the browser cannot. */
  showDirectory?: (dir: SyncDirectoryHandle) => Promise<unknown>;
  now?: () => number;
  /** Called after every successful write (the library counts it as a backup). */
  onSynced?: (at: number) => void;
  /** Wait after a change before syncing. */
  debounceMs?: number;
}

export interface AutoSyncOptions {
  /** How often to look at the folder for new inbox entries while the page is visible. */
  pollMs?: number;
  /** How often to look only for new inbox entries, which is quick. */
  inboxPollMs?: number;
  /** Tells whether the page is visible; polling skips hidden pages. */
  isVisible?: () => boolean;
}

export const FOLDER_POLL_MS = 60_000;
/** How often to look only at whether an AI app left something. That reads one small file. */
export const INBOX_POLL_MS = 5_000;
/** The changes of AI apps that are kept to look at and take back. */
const KEPT_CHANGES = 100;

export const UNSUPPORTED_MESSAGE = 'This browser cannot write to a folder on your computer. Use Chrome, Edge or another Chromium browser.';
const PERMISSION_MESSAGE = 'Allow YapShelf to use the folder again: click Sync now.';

export class FolderSync implements FolderSyncController {
  private readonly now: () => number;
  private queue: Promise<unknown> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** The last library written, without its timestamp, so an unchanged library is not rewritten. */
  private lastWritten: string | undefined;
  /** Picture names worked out before, by chat and link. */
  private readonly keys = new Map<string, string>();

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
      changes: state.changes?.length ? state.changes : undefined,
      needsPermission: permission !== 'granted' || undefined,
      error: state.error,
    };
  }

  choose(): Promise<FolderSyncStatus> {
    return this.connect(false);
  }

  restore(): Promise<FolderSyncStatus> {
    return this.connect(true);
  }

  private async connect(needsLibrary: boolean): Promise<FolderSyncStatus> {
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
    return this.enqueue(async () => {
      // Whatever is in the folder comes in before anything goes out: after a reinstall this library
      // is empty, and the file may be the only copy there is.
      let found: BroughtBack = { appliedInbox: [], pictures: [] };
      try {
        const text = await readLibraryText(handle);
        if (text === undefined && needsLibrary) {
          return { ...(await this.status()), error: `There is no YapShelf library in “${handle.name}”. Choose the folder that has ${LIBRARY_FILE} in it.` };
        }
        if (text !== undefined) found = await this.bringBack(handle, text);
      } catch (error) {
        const reason = error instanceof SyntaxError || !(error instanceof Error) ? 'It is damaged or not finished.' : error.message;
        return { ...(await this.status()), error: `The library in “${handle.name}” could not be read so it was left as it is. ${reason}` };
      }
      await this.options.store.clear();
      await this.options.store.setHandle(handle);
      await this.options.store.setState({ appliedInbox: found.appliedInbox, pictures: found.pictures });
      this.lastWritten = undefined;
      return { ...(await this.run(handle, true)), restored: found.restored };
    });
  }

  /** Merges the library in a folder into this one, with its pictures. */
  private async bringBack(dir: SyncDirectoryHandle, text: string): Promise<BroughtBack> {
    const { repo } = this.options;
    const { library, appliedInbox } = parseLibrary(text);
    // The next write leaves out rows that could not be read, so the file they are in stays.
    if (library.skipped) {
      const at = new Date(this.now()).toISOString().slice(0, 19).replaceAll(':', '-');
      await writeFile(await dir.getFileHandle(LIBRARY_FILE.replace('.json', `-earlier-${at}.json`), { create: true }), text);
    }
    const { added, updated, review } = await mergeBackup(repo, library);
    const kept = await pictureFolder(dir, false);
    const names = [...(kept?.names ?? [])];
    const count = await restorePictures(repo, library.conversations.map((c) => c.id), names, async (name) => {
      const file = await (await kept!.folder.getFileHandle(name)).getFile();
      return new Uint8Array(await file.arrayBuffer());
    });
    // From now on these are looked after here. Anything else in that folder is someone else's.
    const ours = new Set(await Promise.all((await repo.pictureKeys()).map((key) => pictureKey(...key))));
    const conversations = added + updated;
    return {
      restored: conversations || count || review ? { conversations, pictures: count, review } : undefined,
      appliedInbox,
      pictures: names.filter((name) => ours.has(name.split('.')[0]!)),
    };
  }

  async syncNow(): Promise<FolderSyncStatus> {
    const handle = await this.options.store.getHandle();
    if (!handle) return this.status();
    // Called from a click, so the browser may show its permission prompt here.
    if ((await this.permission(handle, true)) !== 'granted') return { ...(await this.status()), error: PERMISSION_MESSAGE };
    return this.enqueue(() => this.run(handle, true));
  }

  undo(changeId: string): Promise<FolderSyncStatus> {
    return this.enqueue(async () => {
      const { repo, store } = this.options;
      const state = await store.getState();
      const change = state.changes?.find((c) => c.id === changeId);
      if (change) {
        await undoChange(repo, change);
        await store.setState({ ...state, changes: state.changes!.filter((c) => c !== change) });
      }
      return this.status();
    });
  }

  async show(): Promise<void> {
    const handle = await this.options.store.getHandle();
    if (!handle) return;
    try {
      await this.options.showDirectory?.(handle);
    } catch (error) {
      // Closing the window is how you leave it.
      if (errorName(error) !== 'AbortError') throw new Error(`“${handle.name}” could not be opened. It may have been moved or deleted.`, { cause: error });
    }
  }

  async disconnect(): Promise<void> {
    clearTimeout(this.timer);
    // After a sync that is under way, so that nothing is written once this returns.
    await this.enqueue(async () => {
      this.lastWritten = undefined;
      await this.options.store.clear();
      return { connected: false };
    });
  }

  /**
   * Syncs soon after a change, without asking for anything: if the browser no longer
   * allows the folder, nothing happens until the user clicks Sync now.
   */
  schedule(unless?: () => Promise<boolean>): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.scheduled(unless).catch(() => {}), this.options.debounceMs ?? 1_500);
  }

  private async scheduled(unless?: () => Promise<boolean>): Promise<void> {
    if (!(await unless?.())) await this.syncIfAllowed();
  }

  /** Syncs when a folder is connected and allowed; never prompts. Unchanged libraries are not rewritten. */
  async syncIfAllowed(): Promise<FolderSyncStatus | undefined> {
    const handle = await this.options.store.getHandle();
    if (!handle || (await this.permission(handle, false)) !== 'granted') return undefined;
    return this.enqueue(async () => {
      // The folder may have been let go of while this waited for its turn.
      const current = await this.options.store.getHandle();
      return current ? this.run(current, false) : this.status();
    });
  }

  /** Syncs only when an AI app has left something that was not applied yet. */
  private async syncIfNews(): Promise<void> {
    const handle = await this.options.store.getHandle();
    if (!handle || (await this.permission(handle, false)) !== 'granted') return;
    const inbox = await readInbox(handle);
    if (inbox.state !== 'ok' || !inbox.ids.length) return;
    const applied = new Set((await this.options.store.getState()).appliedInbox);
    if (inbox.ids.some((id) => !applied.has(id))) await this.syncIfAllowed();
  }

  /**
   * Keeps the folder in step while a workspace is open: syncs once now, again shortly after
   * any change to the library database (made in this page or another one of the same
   * origin), and every `pollMs` so inbox entries from the MCP server arrive. Never prompts.
   * Returns a function that stops it.
   */
  start(options: AutoSyncOptions = {}): () => void {
    const visible = options.isVisible ?? (() => typeof document === 'undefined' || document.visibilityState === 'visible');
    const stop = this.follow();
    void this.syncIfAllowed().catch(() => {});
    const poll = setInterval(() => {
      if (visible()) void this.syncIfAllowed().catch(() => {});
    }, options.pollMs ?? FOLDER_POLL_MS);
    // What you ask an AI app to do should show while you look at it.
    const peek = setInterval(() => {
      if (visible()) void this.syncIfNews().catch(() => {});
    }, options.inboxPollMs ?? INBOX_POLL_MS);
    return () => {
      clearInterval(poll);
      clearInterval(peek);
      stop();
    };
  }

  /**
   * Only the part of `start` that syncs after a change. For the extension's worker, which wakes for
   * a save: it has no page to poll from, and leaves the work to a library page (`unless`) that is open.
   */
  follow({ unless }: { unless?: () => Promise<boolean> } = {}): () => void {
    const prefix = `idb://${this.options.repo.database.name}/`;
    const onMutated = (parts: ObservabilitySet) => {
      if (Object.keys(parts).some((key) => key.startsWith(prefix))) this.schedule(unless);
    };
    Dexie.on('storagemutated', onMutated);
    return () => {
      Dexie.on.storagemutated.unsubscribe(onMutated);
      this.dispose();
    };
  }

  dispose(): void {
    clearTimeout(this.timer);
  }

  /** One at a time, also across tabs and the extension's worker, which share the folder. */
  private enqueue(job: () => Promise<FolderSyncStatus>): Promise<FolderSyncStatus> {
    const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
    const alone = locks ? async () => await locks.request('yapshelf-folder', job) : job;
    const next = this.queue.then(alone, alone);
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
        next.changes = [...result.changes.reverse(), ...(previous.changes ?? [])].slice(0, KEPT_CHANGES);
        const handled = new Set([...already, ...result.applied]);
        // Keep only ids still in the inbox: once the server drops an entry we can forget it.
        next.appliedInbox = inbox.ids.filter((id) => handled.has(id));
        if (!inboxFileSchema.safeParse(inbox.raw).success) next.error = 'The MCP inbox file is not in a format YapShelf understands so it was skipped.';
      } else if (inbox.state === 'missing') {
        next.appliedInbox = [];
      } else {
        next.error = 'The MCP inbox file could not be read. It will be tried again on the next sync.';
      }

      const file: LibraryFile = {
        ...makeBackup(await repo.snapshot(), new Date(this.now())),
        studio: await readStudio(repo.database),
        appliedInbox: next.appliedInbox,
      };
      const body = JSON.stringify({ ...file, exportedAt: '' });
      if (force || merged > 0 || body !== this.lastWritten) {
        await writeFileAtomically(dir, LIBRARY_FILE, JSON.stringify(file));
        await this.writePictures(dir, next);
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
              ? 'The disk is full so the library file could not be written.'
              : 'Syncing to the folder failed. Try again.';
    }
    await store.setState(next);
    return this.status();
  }

  /** Writes the pictures the folder does not have, and takes away the ones whose chat is gone. */
  private async writePictures(dir: SyncDirectoryHandle, state: FolderSyncState): Promise<void> {
    const wanted = new Map<string, [conversationId: string, url: string]>();
    for (const key of await this.options.repo.pictureKeys()) {
      const id = key.join('\n');
      if (!this.keys.has(id)) this.keys.set(id, await pictureKey(...key));
      wanted.set(this.keys.get(id)!, key);
    }
    const ours = state.pictures ?? [];
    const kept = wanted.size || ours.length ? await pictureFolder(dir, wanted.size > 0) : undefined;
    if (!kept) return;
    const keyOf = (name: string) => name.split('.')[0]!;
    const written = ours.filter((name) => kept.names.has(name) && wanted.has(keyOf(name)));
    const there = new Set(written.map(keyOf));
    // Noted as it goes, so a full disk half way does not lose track of what was written.
    state.pictures = written;
    for (const [key, [id, url]] of wanted) {
      if (there.has(key)) continue;
      const picture = await this.options.repo.getImage(id, url);
      if (!picture) continue;
      const name = await pictureFile(id, url, picture.type);
      await writeFile(await kept.folder.getFileHandle(name, { create: true }), picture.bytes);
      written.push(name);
    }
    for (const name of ours) if (kept.names.has(name) && !wanted.has(keyOf(name))) await kept.folder.removeEntry(name).catch(() => {});
  }
}
