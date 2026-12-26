import Dexie from 'dexie';
import { makeBackup } from './import/files';
import { emptySnapshot, type LibrarySnapshot } from './snapshot';

/**
 * A storage upgrade cannot be undone: an older build cannot open a newer database. So before the
 * database is first opened at a newer version, a copy of the library as it was is saved as an
 * ordinary YapShelf backup (`yapshelf-backup` v2), which any older build can import. The copy is
 * kept in a separate small database until the person downloads or dismisses it.
 */

export const SAFETY_DB_NAME = 'yapshelf-safety-copy';

/** Where the copy for a library database is kept. The extension's `threadkeep` uses the plain name. */
export function safetyNameFor(dbName: string): string {
  return dbName === 'threadkeep' ? SAFETY_DB_NAME : `${dbName}-safety-copy`;
}
/** The database version (as Dexie counts) that this build upgrades to. */
export const CURRENT_DB_VERSION = 9;

export interface SafetyCopy {
  createdAt: number;
  /** The database version the library had before the upgrade. */
  fromVersion: number;
  conversations: number;
  /** The backup file, as JSON text. */
  json: string;
}

export type SafetyCopyOutcome = 'taken' | 'not-needed' | 'failed';

interface Names {
  /** The library database to check. */
  name: string;
  safetyName?: string;
  targetVersion?: number;
  now?: () => number;
}

function safetyDb(name: string): Dexie {
  const db = new Dexie(name);
  db.version(1).stores({ copies: 'id' });
  return db;
}

/** Table names in an older database, mapped to the snapshot field they fill. */
const TABLES: Record<string, keyof LibrarySnapshot> = {
  conversations: 'conversations',
  projects: 'projects',
  projectConversations: 'projectConversations',
  items: 'items',
  memoryRevisions: 'memoryRevisions',
  activity: 'activity',
  conversationMeta: 'meta',
  smartFolders: 'folders',
  prompts: 'prompts',
  sketches: 'sketches',
};

/**
 * Saves a safety copy when the library on disk is older than this build's database version and has
 * something in it. Reads the old database as it is (it never upgrades it) and never throws; call it
 * before anything else opens the database.
 */
export async function takeSafetyCopy(opts: Names): Promise<SafetyCopyOutcome> {
  const { name, safetyName = safetyNameFor(name), targetVersion = CURRENT_DB_VERSION, now = Date.now } = opts;
  let old: Dexie | undefined;
  let safety: Dexie | undefined;
  try {
    if (!(await Dexie.exists(name))) return 'not-needed';
    old = new Dexie(name);
    await old.open(); // no versions declared: opens whatever is there, without upgrading it
    const from = old.verno;
    if (from >= targetVersion) return 'not-needed';
    const snapshot: Record<string, unknown[]> = { ...(emptySnapshot() as unknown as Record<string, unknown[]>) };
    for (const table of old.tables) {
      const field = TABLES[table.name];
      if (field) snapshot[field] = await table.toArray();
    }
    const library = snapshot as unknown as LibrarySnapshot;
    if (library.conversations.length === 0 && library.items.length === 0 && library.projects.length === 0) return 'not-needed';
    safety = safetyDb(safetyName);
    const id = `before-v${targetVersion}`;
    if (await safety.table('copies').get(id)) return 'not-needed'; // one copy per upgrade, never replaced
    const copy: SafetyCopy = { createdAt: now(), fromVersion: from, conversations: library.conversations.length, json: JSON.stringify(makeBackup(library, new Date(now()))) };
    await safety.table('copies').put({ id, ...copy });
    return 'taken';
  } catch {
    return 'failed';
  } finally {
    old?.close();
    safety?.close();
  }
}

/** The pending safety copy, or null when there is none. */
export async function readSafetyCopy(safetyName = SAFETY_DB_NAME): Promise<SafetyCopy | null> {
  if (!(await Dexie.exists(safetyName))) return null;
  const db = safetyDb(safetyName);
  try {
    const row = (await db.table('copies').toCollection().first()) as (SafetyCopy & { id: string }) | undefined;
    return row ?? null;
  } finally {
    db.close();
  }
}

/** Deletes the safety copy, after it was downloaded or dismissed. */
export async function discardSafetyCopy(safetyName = SAFETY_DB_NAME): Promise<void> {
  if (!(await Dexie.exists(safetyName))) return;
  await Dexie.delete(safetyName);
}
