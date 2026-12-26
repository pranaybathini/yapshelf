import { useSyncExternalStore } from 'react';

/** Words you do not want to see in the word cloud. Kept in this browser only. */
const KEY = 'yapshelf.hiddenWords';

function load(): ReadonlySet<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return new Set(Array.isArray(raw) ? raw.filter((w): w is string => typeof w === 'string') : []);
  } catch {
    return new Set();
  }
}

let words = load();
const listeners = new Set<() => void>();

function save(next: ReadonlySet<string>): void {
  words = next;
  try {
    if (next.size) localStorage.setItem(KEY, JSON.stringify([...next]));
    else localStorage.removeItem(KEY);
  } catch {
    // It still works for this visit.
  }
  listeners.forEach((l) => l());
}

export const hideWord = (word: string) => save(new Set([...words, word]));
export const resetHiddenWords = () => save(new Set());

export function useHiddenWords(): ReadonlySet<string> {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => words,
  );
}
