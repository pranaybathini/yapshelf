/**
 * Search for the workspace, written against the `LibraryIndex` contract in
 * docs/architecture/contracts.md.
 *
 * `LibraryIndex` (conversations, messages and items) is being built in core in parallel and
 * is not in this branch yet, so this adapter currently falls back to core's existing
 * `ConversationIndex`, which covers conversations only. When core exports `LibraryIndex`,
 * replace `createSearchIndex` with:
 *
 *   import { LibraryIndex } from '@yapshelf/core/search';
 *   export const SEARCH_KINDS: HitKind[] = ['conversation', 'message', 'item'];
 *   export function createSearchIndex(snapshot: LibrarySnapshot): SearchIndex { return new LibraryIndex(snapshot); }
 *
 * and delete the local contract types below in favour of core's.
 */
import type { KnowledgeType } from '@yapshelf/core/model';
import type { Provider } from '@yapshelf/core/schema';
import { ConversationIndex } from '@yapshelf/core/search';
import { LibraryView, type LibrarySnapshot } from '@yapshelf/core/snapshot';

// ---- Contract types (copied from docs/architecture/contracts.md; remove once core exports them)
export type HitKind = 'conversation' | 'message' | 'item';
export interface LibraryHit {
  kind: HitKind;
  id: string;
  conversationId?: string;
  messageId?: string;
  itemId?: string;
  title: string;
  snippet?: string;
  score: number;
  terms: string[];
  provider?: Provider;
  itemType?: KnowledgeType;
}
export interface LibrarySearchOptions {
  kinds?: HitKind[];
  provider?: Provider;
  projectId?: string;
  itemType?: KnowledgeType;
  includeSuperseded?: boolean;
  limit?: number;
  offset?: number;
}
export interface SearchIndex {
  search(query: string, opts?: LibrarySearchOptions): { hits: LibraryHit[]; total: number };
}

/** Which implementation is active, so the UI can say what is searched. */
export const SEARCH_ADAPTER: 'library-index' | 'conversation-fallback' = 'conversation-fallback';
/** The kinds of results the active implementation can return. */
export const SEARCH_KINDS: readonly HitKind[] = ['conversation'];

/** Fallback over ConversationIndex: conversation hits only, with provider and project filters. */
class ConversationSearch implements SearchIndex {
  private readonly index: ConversationIndex;
  private readonly view: LibraryView;

  constructor(snapshot: LibrarySnapshot) {
    this.index = new ConversationIndex(snapshot.conversations);
    this.view = new LibraryView(snapshot);
  }

  search(query: string, opts: LibrarySearchOptions = {}): { hits: LibraryHit[]; total: number } {
    if (opts.kinds && !opts.kinds.includes('conversation')) return { hits: [], total: 0 };
    const inProject = opts.projectId ? new Set(this.view.conversationIdsFor(opts.projectId)) : undefined;
    const all = this.index
      .search(query, opts.provider ?? 'all')
      .filter((h) => !inProject || inProject.has(h.id))
      .flatMap((h): LibraryHit[] => {
        const c = this.view.conversationsById.get(h.id);
        if (!c) return [];
        return [{ kind: 'conversation', id: c.id, conversationId: c.id, title: c.title, snippet: h.snippet, score: h.score, terms: h.terms, provider: c.provider }];
      });
    const offset = opts.offset ?? 0;
    const limit = opts.limit ?? 50;
    return { hits: all.slice(offset, offset + limit), total: all.length };
  }
}

export function createSearchIndex(snapshot: LibrarySnapshot): SearchIndex {
  return new ConversationSearch(snapshot);
}
