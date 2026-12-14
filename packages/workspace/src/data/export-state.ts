/** When this browser last exported the whole library or its new and changed part. Per device. */
export const LAST_EXPORT_KEY = 'yapshelf.lastExportAt';

export function lastExportAt(): number | undefined {
  try {
    const v = Number(localStorage.getItem(LAST_EXPORT_KEY));
    return Number.isFinite(v) && v > 0 ? v : undefined;
  } catch {
    return undefined;
  }
}

export function noteExport(at: number): void {
  try {
    localStorage.setItem(LAST_EXPORT_KEY, String(at));
  } catch {
    // Not remembered when storage is unavailable; the export itself still happened.
  }
}

/** True when a conversation was saved or updated after `since`. With no earlier export, everything counts. */
export function changedSince(c: { savedAt: number; updatedAt?: number }, since: number | undefined): boolean {
  return since === undefined || Math.max(c.savedAt, c.updatedAt ?? 0) > since;
}
