import { useSyncExternalStore } from 'react';

/**
 * Small per-device reading state: which conversations were opened lately. It is stored in this
 * browser only (it is not part of the library, a backup or an export). Stars used to live here
 * too; they are now kept in the library (see kept.ts) and old ones are moved over once.
 */
const RECENT_KEY = 'yapshelf.recent';
export const RECENT_LIMIT = 12;

interface LocalState {
  /** Newest first. */
  recent: readonly { id: string; at: number; messageId?: string }[];
}

function load(): LocalState {
  try {
    const rec = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown;
    return {
      recent: Array.isArray(rec)
        ? rec
            .filter((x): x is { id: string; at: number; messageId?: string } => !!x && typeof x.id === 'string' && typeof x.at === 'number')
            .slice(0, RECENT_LIMIT)
        : [],
    };
  } catch {
    return { recent: [] };
  }
}

let state: LocalState | undefined;
const listeners = new Set<() => void>();
const get = (): LocalState => (state ??= load());

function commit(next: LocalState): void {
  state = next;
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next.recent));
  } catch {
    // Not persisted when storage is unavailable; it still works for this visit.
  }
  listeners.forEach((l) => l());
}

export function noteOpened(id: string, at = Date.now(), messageId?: string): void {
  const s = get();
  const last = s.recent.find((r) => r.id === id);
  const passage = messageId ?? last?.messageId;
  if (s.recent[0]?.id === id && passage === last?.messageId) return;
  commit({ ...s, recent: [{ id, at, messageId: passage }, ...s.recent.filter((r) => r.id !== id)].slice(0, RECENT_LIMIT) });
}

export function resetLocalState(): void {
  state = undefined;
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useLocalState(): LocalState {
  return useSyncExternalStore(subscribe, get, get);
}
