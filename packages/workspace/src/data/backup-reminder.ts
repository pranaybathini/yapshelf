import { useSyncExternalStore } from 'react';

/**
 * A reminder to back up, for people who keep their library only in this browser. It uses the time
 * of the last backup or export from this device, and nothing else: no timers, no background work,
 * and no new permission. It shows on the Home page when YapShelf is open.
 */

const KEY = 'yapshelf.backupReminder';
const DAY = 24 * 60 * 60 * 1000;
/** Fewer saved chats than this and a lost library is not worth nagging about. */
export const REMINDER_MIN_CONVERSATIONS = 3;

export const REMINDER_CHOICES = [
  { days: 7, label: 'Every week' },
  { days: 14, label: 'Every two weeks' },
  { days: 30, label: 'Every month' },
  { days: 0, label: 'Never remind me' },
] as const;

export interface ReminderSettings {
  /** 0 turns it off. */
  everyDays: number;
  /** No reminder before this time. */
  snoozedUntil?: number;
}

const DEFAULTS: ReminderSettings = { everyDays: 14 };

export function readReminderSettings(): ReminderSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<ReminderSettings> | null;
    const days = raw?.everyDays;
    return {
      everyDays: typeof days === 'number' && REMINDER_CHOICES.some((c) => c.days === days) ? days : DEFAULTS.everyDays,
      snoozedUntil: typeof raw?.snoozedUntil === 'number' && raw.snoozedUntil > 0 ? raw.snoozedUntil : undefined,
    };
  } catch {
    return DEFAULTS;
  }
}

const listeners = new Set<() => void>();
let cache = readReminderSettings();

export function writeReminderSettings(next: ReminderSettings): void {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Kept for this session only when storage is unavailable.
  }
  for (const l of listeners) l();
}

export function useReminderSettings(): ReminderSettings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => cache,
  );
}

let backupTick = 0;
const tickListeners = new Set<() => void>();

/** Called when a backup has just been made, so anything showing "last backup" can update. */
export function announceBackup(): void {
  backupTick += 1;
  for (const l of tickListeners) l();
}

/** Changes whenever a backup is made from this workspace; use it to re-read the last backup time. */
export function useBackupTick(): number {
  return useSyncExternalStore(
    (cb) => {
      tickListeners.add(cb);
      return () => tickListeners.delete(cb);
    },
    () => backupTick,
  );
}

/** Test helper: forget what was stored. */
export function resetReminderSettings(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to forget.
  }
  cache = readReminderSettings();
  for (const l of listeners) l();
}

export interface BackupDue {
  /** Whole days since the last backup, or null when there has never been one. */
  daysSince: number | null;
  /** Conversations saved or changed after the last backup. */
  unsaved: number;
}

/** Whether to remind now, and what to say. Pure, so it is easy to test. */
export function backupDue(input: {
  now: number;
  conversations: readonly { savedAt: number; updatedAt?: number }[];
  lastBackupAt: number | undefined;
  settings: ReminderSettings;
  /** A folder can be chosen, which is done once. That is worth asking from the first chat on. */
  folder?: boolean;
}): BackupDue | null {
  const { now, conversations, lastBackupAt, settings } = input;
  if (settings.everyDays <= 0) return null;
  if (settings.snoozedUntil !== undefined && now < settings.snoozedUntil) return null;
  if (conversations.length < (input.folder ? 1 : REMINDER_MIN_CONVERSATIONS)) return null;
  const unsaved = lastBackupAt === undefined ? conversations.length : conversations.filter((c) => Math.max(c.savedAt, c.updatedAt ?? 0) > lastBackupAt).length;
  if (unsaved === 0) return null;
  if (lastBackupAt === undefined) return { daysSince: null, unsaved };
  const age = now - lastBackupAt;
  if (age < settings.everyDays * DAY) return null;
  return { daysSince: Math.floor(age / DAY), unsaved };
}

/** A week of quiet after "Remind me later". */
export const SNOOZE_MS = 7 * DAY;
