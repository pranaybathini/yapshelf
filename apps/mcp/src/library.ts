import { readFile, stat } from 'node:fs/promises';
import { BACKUP_FORMAT, BACKUP_VERSION, ImportError, importFromJson } from '@yapshelf/core/import/files';
import { LIBRARY_FILE } from '@yapshelf/core/inbox';
import { LibraryIndex } from '@yapshelf/core/search';
import { LibraryView } from '@yapshelf/core/snapshot';
import { checkLibraryFile, FolderError, SETUP_HINT, type LibraryFolder } from './paths';

/** Libraries larger than this are refused rather than risk running the machine out of memory. */
export const DEFAULT_MAX_LIBRARY_BYTES = 200 * 1024 * 1024;

export interface LoadedLibrary {
  view: LibraryView;
  index: LibraryIndex;
  /** Inbox entry ids the extension says it has applied. */
  appliedInbox: ReadonlySet<string>;
  /** When the extension wrote the file (ISO), if it says. */
  exportedAt?: string;
  /** Rows that failed validation and were left out. */
  skipped: number;
  /** File modification time (ms). */
  modifiedAt: number;
  bytes: number;
}

interface Fingerprint {
  mtimeMs: number;
  size: number;
  ino: number;
}

/**
 * Reads `yapshelf-library.json` on demand and keeps the parsed library until the file
 * changes (by modification time, size or inode, since the extension replaces it with a
 * rename). Never writes the file.
 */
export class LibraryStore {
  private cached?: { fp: Fingerprint; library: LoadedLibrary };
  private loading?: { fp: Fingerprint; promise: Promise<LoadedLibrary> };
  /** How many times the file has been parsed; for tests and diagnostics. */
  loads = 0;

  constructor(
    readonly folder: LibraryFolder,
    private readonly maxBytes = DEFAULT_MAX_LIBRARY_BYTES,
    private readonly log: (message: string) => void = () => {},
  ) {}

  async get(): Promise<LoadedLibrary> {
    const target = await checkLibraryFile(this.folder);
    const info = await stat(target);
    const fp: Fingerprint = { mtimeMs: info.mtimeMs, size: info.size, ino: info.ino };
    if (this.cached && same(this.cached.fp, fp)) return this.cached.library;
    if (this.loading && same(this.loading.fp, fp)) return this.loading.promise;
    if (info.size > this.maxBytes) {
      throw new FolderError(
        `${LIBRARY_FILE} is ${mb(info.size)} MB, more than the ${mb(this.maxBytes)} MB this server reads. Start the server with a larger --max-library-mb if your machine has the memory.`,
      );
    }
    const promise = this.load(target, fp).finally(() => {
      if (this.loading?.promise === promise) this.loading = undefined;
    });
    this.loading = { fp, promise };
    return promise;
  }

  private async load(target: string, fp: Fingerprint): Promise<LoadedLibrary> {
    const text = await readFile(target, 'utf8');
    const library = parseLibraryFile(text, fp.mtimeMs, fp.size);
    this.loads++;
    this.cached = { fp, library };
    this.log(
      `Loaded ${LIBRARY_FILE}: ${library.view.snapshot.conversations.length} conversations, ${library.view.snapshot.items.length} items${library.skipped ? `, ${library.skipped} invalid rows skipped` : ''}.`,
    );
    return library;
  }
}

function same(a: Fingerprint, b: Fingerprint): boolean {
  return a.mtimeMs === b.mtimeMs && a.size === b.size && a.ino === b.ino;
}

function mb(bytes: number): number {
  return Math.round((bytes / (1024 * 1024)) * 10) / 10;
}

/** Parses and validates the library file with core's backup import. */
export function parseLibraryFile(text: string, modifiedAt = Date.now(), bytes = text.length): LoadedLibrary {
  let data: unknown;
  try {
    // Some editors put a byte order mark in front, which JSON.parse refuses.
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    // The extension writes through a temporary file and a rename, so a half-written file is unlikely;
    // a hand-edited or damaged one is not.
    throw new FolderError(`${LIBRARY_FILE} is not valid JSON. ${SETUP_HINT} YapShelf will write it again on the next sync.`);
  }
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : undefined;
  if (!record || record.format !== BACKUP_FORMAT) {
    throw new FolderError(`${LIBRARY_FILE} is not a YapShelf library file. ${SETUP_HINT}`);
  }
  if (record.version !== BACKUP_VERSION) {
    throw new FolderError(`${LIBRARY_FILE} was written by a different version of YapShelf. Update the YapShelf MCP server and the extension.`);
  }
  let result;
  try {
    result = importFromJson(data);
  } catch (error) {
    if (error instanceof ImportError) throw new FolderError(`${LIBRARY_FILE} could not be read: ${error.message}`);
    throw error;
  }
  const extras = result.extras ?? { projects: [], projectConversations: [], items: [], memoryRevisions: [] };
  const snapshot = { conversations: result.conversations, ...extras, activity: [] };
  const applied = Array.isArray(record.appliedInbox) ? record.appliedInbox.filter((x): x is string => typeof x === 'string') : [];
  return {
    view: new LibraryView(snapshot),
    index: new LibraryIndex(snapshot),
    appliedInbox: new Set(applied),
    exportedAt: typeof record.exportedAt === 'string' && record.exportedAt ? record.exportedAt : undefined,
    skipped: result.skipped,
    modifiedAt,
    bytes,
  };
}
