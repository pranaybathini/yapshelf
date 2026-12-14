/** Workspace search over conversations, messages and knowledge items (core's LibraryIndex). */
import { LibraryIndex, type HitKind } from '@yapshelf/core/search';
import type { LibrarySnapshot } from '@yapshelf/core/snapshot';

export type { HitKind, LibraryHit, LibrarySearchOptions } from '@yapshelf/core/search';
export type SearchIndex = Pick<LibraryIndex, 'search' | 'syncAsync'>;

/** Which implementation is active, so the UI can say what is searched. */
export const SEARCH_ADAPTER: 'library-index' | 'conversation-fallback' = 'library-index';
/** The kinds of results the active implementation can return. */
export const SEARCH_KINDS: readonly HitKind[] = ['conversation', 'message', 'item'];

export function createSearchIndex(snapshot: LibrarySnapshot): SearchIndex {
  return new LibraryIndex(snapshot);
}

/** An empty index to be filled with `syncAsync`, which only does the work for what changed. */
export function createEmptySearchIndex(): SearchIndex {
  return new LibraryIndex({ conversations: [], projects: [], projectConversations: [], items: [], memoryRevisions: [], activity: [] });
}
