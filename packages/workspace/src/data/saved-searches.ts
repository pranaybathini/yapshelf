import { useSyncExternalStore } from 'react';
import type { Provider } from '@yapshelf/core/schema';

/** Searches kept for one-click reuse. Stored in this browser only, not in the library or a backup. */
export const SAVED_SEARCHES_KEY = 'yapshelf.savedSearches';
export const SAVED_SEARCH_LIMIT = 30;

export interface SavedSearch {
  id: string;
  query: string;
  provider?: Provider;
  projectId?: string;
  at: number;
  semantic?: boolean;
  filter?: string;
}

const sameSearch = (a: Pick<SavedSearch, 'query' | 'provider' | 'projectId' | 'filter' | 'semantic'>, b: Pick<SavedSearch, 'query' | 'provider' | 'projectId' | 'filter' | 'semantic'>) =>
  a.query.trim().toLowerCase() === b.query.trim().toLowerCase() && a.provider === b.provider && a.projectId === b.projectId && !!a.semantic === !!b.semantic && (a.filter??'All results')===(b.filter??'All results');

function load(): readonly SavedSearch[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_SEARCHES_KEY) ?? '[]') as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((x): x is SavedSearch => !!x && typeof x.id === 'string' && typeof x.query === 'string' && x.query.trim() !== '' && typeof x.at === 'number')
      .slice(0, SAVED_SEARCH_LIMIT);
  } catch {
    return [];
  }
}

let state: readonly SavedSearch[] | undefined;
const listeners = new Set<() => void>();
const get = (): readonly SavedSearch[] => (state ??= load());

function commit(next: readonly SavedSearch[]): void {
  state = next;
  try {
    localStorage.setItem(SAVED_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Not persisted when storage is unavailable; it still works for this visit.
  }
  listeners.forEach((l) => l());
}

/** Saves a search at the top of the list. Saving the same search again only moves it up. */
export function saveSearch(search: Pick<SavedSearch, 'query' | 'provider' | 'projectId' | 'filter' | 'semantic'>, at = Date.now()): void {
  const query = search.query.trim();
  if (!query) return;
  const entry: SavedSearch = { id: `s${at.toString(36)}${Math.random().toString(36).slice(2, 6)}`, query, provider: search.provider, projectId: search.projectId, filter:search.filter, semantic:search.semantic, at };
  commit([entry, ...get().filter((s) => !sameSearch(s, entry))].slice(0, SAVED_SEARCH_LIMIT));
}

export function removeSavedSearch(id: string): void {
  commit(get().filter((s) => s.id !== id));
}

export function isSaved(search: Pick<SavedSearch, 'query' | 'provider' | 'projectId' | 'filter' | 'semantic'>, list: readonly SavedSearch[] = get()): boolean {
  return list.some((s) => sameSearch(s, search));
}

export function resetSavedSearches(): void {
  state = undefined;
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useSavedSearches(): readonly SavedSearch[] {
  return useSyncExternalStore(subscribe, get, get);
}
