import Dexie, { type Table } from 'dexie';
import type { SyncDirectoryHandle } from './folder';

/**
 * The extension's own small settings database, separate from the library (`threadkeep`).
 * It holds the folder the user picked for MCP sync (browsers can keep a folder handle
 * only in IndexedDB) and what the last sync did.
 */
export const EXTENSION_DB_NAME = 'yapshelf-extension';

interface KeyValue {
  key: string;
  value: unknown;
}

export class ExtensionDB extends Dexie {
  kv!: Table<KeyValue, string>;

  constructor(name = EXTENSION_DB_NAME) {
    super(name);
    this.version(1).stores({ kv: 'key' });
  }
}

export interface FolderSyncState {
  /** Inbox entry ids already applied that are still in the inbox file. */
  appliedInbox: string[];
  lastSyncedAt?: number;
  /** MCP items merged on the last sync. */
  inboxApplied?: number;
  /** A problem from the last sync, in plain words. */
  error?: string;
}

export interface SyncStore {
  getHandle(): Promise<SyncDirectoryHandle | undefined>;
  setHandle(handle: SyncDirectoryHandle): Promise<void>;
  getState(): Promise<FolderSyncState>;
  setState(state: FolderSyncState): Promise<void>;
  /** Forgets the folder and the sync state. Files already written stay where they are. */
  clear(): Promise<void>;
}

const HANDLE = 'folderSync.handle';
const STATE = 'folderSync.state';

function cleanState(raw: unknown): FolderSyncState {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<FolderSyncState>;
  return {
    appliedInbox: Array.isArray(s.appliedInbox) ? s.appliedInbox.filter((x): x is string => typeof x === 'string') : [],
    lastSyncedAt: typeof s.lastSyncedAt === 'number' ? s.lastSyncedAt : undefined,
    inboxApplied: typeof s.inboxApplied === 'number' ? s.inboxApplied : undefined,
    error: typeof s.error === 'string' ? s.error : undefined,
  };
}

export function dexieSyncStore(db: ExtensionDB = new ExtensionDB()): SyncStore {
  return {
    async getHandle() {
      return (await db.kv.get(HANDLE))?.value as SyncDirectoryHandle | undefined;
    },
    async setHandle(handle) {
      await db.kv.put({ key: HANDLE, value: handle });
    },
    async getState() {
      return cleanState((await db.kv.get(STATE))?.value);
    },
    async setState(state) {
      await db.kv.put({ key: STATE, value: state });
    },
    async clear() {
      await db.kv.bulkDelete([HANDLE, STATE]);
    },
  };
}

/** A store kept in memory, for tests and for browsers without IndexedDB handle support. */
export function memorySyncStore(): SyncStore {
  let handle: SyncDirectoryHandle | undefined;
  let state: FolderSyncState = { appliedInbox: [] };
  return {
    getHandle: async () => handle,
    setHandle: async (h) => {
      handle = h;
    },
    getState: async () => cleanState(structuredClone(state)),
    setState: async (s) => {
      state = structuredClone(s);
    },
    clear: async () => {
      handle = undefined;
      state = { appliedInbox: [] };
    },
  };
}
