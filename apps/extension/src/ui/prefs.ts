/**
 * Small settings kept in chrome.storage.local (the `storage` permission; see PERMISSIONS.md).
 * The library itself is never stored here; it lives in IndexedDB.
 */

export interface StorageArea {
  get(keys: string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

/** Whether the Save button replaces the saved copy. Off by default: new messages are added instead. */
export async function readReplaceIncoming(storage: StorageArea): Promise<boolean> {
  return (await storage.get(['ys.replaceIncoming']))['ys.replaceIncoming'] === true;
}

export const PREF_KEYS = {
  lastBackupAt: 'ys.lastBackupAt',
  inlineHighlighter: 'ys.inlineHighlighter',
  promptLauncher: 'ys.promptLauncher',
} as const;

export interface Prefs {
  /** When the user last exported a backup or synced to their folder (epoch ms). */
  lastBackupAt?: number;
  /** Show the Highlight button next to a selection on chat pages. On by default. */
  inlineHighlighter: boolean;
  promptLauncher: boolean;
}

export async function readPrefs(area: StorageArea): Promise<Prefs> {
  const raw = await area.get(Object.values(PREF_KEYS));
  const last = raw[PREF_KEYS.lastBackupAt];
  const inline = raw[PREF_KEYS.inlineHighlighter];
  return {
    lastBackupAt: typeof last === 'number' && Number.isFinite(last) && last > 0 ? last : undefined,
    promptLauncher: raw[PREF_KEYS.promptLauncher] !== false,
    inlineHighlighter: typeof inline === 'boolean' ? inline : true,
  };
}

export async function recordBackup(area: StorageArea, at: number): Promise<void> {
  await area.set({ [PREF_KEYS.lastBackupAt]: at });
}

export async function setInlineHighlighter(area: StorageArea, on: boolean): Promise<void> {
  await area.set({ [PREF_KEYS.inlineHighlighter]: on });
}

export const BACKUP_REMINDER_DAYS = 14;
export const BACKUP_REMINDER_MIN_CONVERSATIONS = 20;
const DAY = 24 * 60 * 60 * 1000;

export interface BackupReminder {
  /** Days since the last backup, or null when there has never been one. */
  daysSince: number | null;
}

/**
 * A reminder shows when the library is worth protecting (at least 20 conversations) and
 * the last backup is more than 14 days old, or there has never been one.
 */
export function backupReminder(conversationCount: number, lastBackupAt: number | undefined, now: number): BackupReminder | null {
  if (conversationCount < BACKUP_REMINDER_MIN_CONVERSATIONS) return null;
  if (lastBackupAt === undefined) return { daysSince: null };
  const age = now - lastBackupAt;
  if (age <= BACKUP_REMINDER_DAYS * DAY) return null;
  return { daysSince: Math.floor(age / DAY) };
}
