import { fingerprint } from './memo';
import MiniSearch, { type SearchResult } from 'minisearch';
import type { Conversation, Provider } from './schema';
import type { KnowledgeItem, KnowledgeType, ProjectConversation } from './model';
import type { LibrarySnapshot } from './snapshot';

export type Filter = 'all' | Provider | 'clips';

interface Doc {
  id: string;
  title: string;
  text: string;
  provider: Provider;
  kind: Conversation['kind'];
}

export interface SearchHit {
  id: string;
  score: number;
  snippet?: string;
  terms: string[];
}

/** Full-text index over titles and message text, with prefix and light fuzzy matching. */
export class ConversationIndex {
  private readonly mini = new MiniSearch<Doc>({
    fields: ['title', 'text'],
    storeFields: ['provider', 'kind'],
    searchOptions: {
      boost: { title: 3 },
      prefix: true,
      fuzzy: (term) => (term.length >= 5 ? 0.2 : false),
      combineWith: 'AND',
    },
  });
  private readonly texts = new Map<string, string>();

  constructor(conversations: Conversation[] = []) {
    this.addAll(conversations);
  }

  get size(): number {
    return this.mini.documentCount;
  }

  addAll(conversations: Conversation[]): void {
    for (const c of conversations) this.upsert(c);
  }

  upsert(c: Conversation): void {
    if (this.mini.has(c.id)) this.mini.discard(c.id);
    const text = c.messages.map((m) => m.content).join('\n\n');
    this.texts.set(c.id, text);
    this.mini.add({ id: c.id, title: c.title, text, provider: c.provider, kind: c.kind });
  }

  remove(id: string): void {
    if (this.mini.has(id)) this.mini.discard(id);
    this.texts.delete(id);
  }

  search(query: string, filter: Filter = 'all'): SearchHit[] {
    const q = query.trim();
    if (!q) return [];
    const results = this.mini.search(q, {
      filter: (r) => matchesFilter(r.provider as Provider, r.kind as Conversation['kind'], filter),
    });
    return results.map((r) => ({
      id: String(r.id),
      score: r.score,
      terms: r.terms,
      snippet: makeSnippet(this.texts.get(String(r.id)) ?? '', r.terms),
    }));
  }
}

export function matchesFilter(provider: Provider, kind: Conversation['kind'], filter: Filter): boolean {
  if (filter === 'all') return true;
  if (filter === 'clips') return kind === 'clip';
  return provider === filter && kind === 'conversation';
}

/** A short excerpt around the first matching term, on one line. */
export function makeSnippet(source: string, terms: string[], radius = 80): string | undefined {
  if (!source) return undefined;
  // Bold marks, code ticks, strike-through, and heading or quote markers read as noise in a one-line excerpt.
  const text = source.replace(/\*\*|`+|~~|^#{1,6}[ \t]+|^>[ \t]?/gm, '');
  const lower = text.toLowerCase();
  let at = -1;
  for (const term of terms) {
    const i = lower.indexOf(term.toLowerCase());
    if (i !== -1 && (at === -1 || i < at)) at = i;
  }
  if (at === -1) return undefined;
  const start = Math.max(0, at - radius);
  const end = Math.min(text.length, at + radius);
  const body = text.slice(start, end).replace(/\s+/g, ' ').trim();
  return `${start > 0 ? '…' : ''}${body}${end < text.length ? '…' : ''}`;
}

// ---------------------------------------------------------------------------------------
// LibraryIndex: one index over conversations, messages and knowledge items.

export type HitKind = 'conversation' | 'message' | 'item';
export const HIT_KINDS: readonly HitKind[] = ['conversation', 'message', 'item'];

export interface LibraryHit {
  kind: HitKind;
  /** conversation id | `${conversationId}#${messageId}` | item id */
  id: string;
  conversationId?: string;
  messageId?: string;
  itemId?: string;
  /** Conversation title, or item title. */
  title: string;
  /** One line around the first match. */
  snippet?: string;
  score: number;
  /** Matched terms (and quoted phrases), for highlighting. */
  terms: string[];
  provider?: Provider;
  itemType?: KnowledgeType;
}

export interface LibrarySearchOptions {
  /** Default: all kinds. */
  kinds?: HitKind[];
  provider?: Provider;
  /** Restrict to a project's conversations and items (see `LibraryView.itemsFor`). */
  projectId?: string;
  /** Only what belongs to these conversations. */
  conversations?: ReadonlySet<string>;
  /** Only items of this type. Setting it leaves out conversation and message hits. */
  itemType?: KnowledgeType;
  /** Decisions that were replaced are hidden unless asked for. */
  includeSuperseded?: boolean;
  /** Items the user rejected are hidden unless asked for. */
  includeRejected?: boolean;
  /** Default 50. */
  limit?: number;
  offset?: number;
}

export interface LibrarySearchResult {
  hits: LibraryHit[];
  total: number;
  /** No text has every word, so these have at least half of the telling ones, closest first. */
  partial?: true;
}

interface LibraryDoc {
  key: string;
  kind: HitKind;
  title: string;
  text: string;
  comment: string;
  tags: string;
  /** For messages: the conversation title, so "lisbon alfama" finds Alfama in the Lisbon chat. */
  context: string;
  conversationId?: string;
  messageId?: string;
  itemId?: string;
  provider?: Provider;
  itemType?: KnowledgeType;
  itemProjectId?: string;
  superseded?: boolean;
  rejected?: boolean;
}

type StoredDoc = Pick<
  LibraryDoc,
  'kind' | 'conversationId' | 'messageId' | 'itemId' | 'provider' | 'itemType' | 'itemProjectId' | 'superseded' | 'rejected'
>;

/** Very common English words carry no meaning in a search and only grow the index. */
const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'in', 'is', 'it', 'of', 'on', 'or',
  'that', 'the', 'this', 'to', 'was', 'were', 'with',
]);

/** Words of a question that say nothing about its answer. Dropped only when no text has every word. */
const QUESTION_WORDS = new Set([
  'about', 'any', 'can', 'could', 'did', 'discuss', 'discussed', 'do', 'does', 'had', 'has', 'have', 'how', 'i', 'me',
  'mention', 'mentioned', 'my', 'our', 'said', 'say', 'should', 'some', 'talk', 'talked', 'tell', 'there', 'told', 'us',
  'versus', 'vs', 'we', 'what', 'when', 'where', 'which', 'who', 'why', 'will', 'would', 'you', 'your',
]);

function processTerm(term: string): string | null {
  const t = term.toLowerCase();
  return STOP_WORDS.has(t) ? null : t;
}

const DEFAULT_LIMIT = 50;

/** Splits a query into plain words and "quoted phrases". */
export function parseQuery(query: string): { words: string[]; phrases: string[] } {
  const phrases: string[] = [];
  const rest = query.replace(/"([^"]*)"/g, (_, inner: string) => {
    const p = inner.replace(/\s+/g, ' ').trim();
    if (p) phrases.push(p);
    return ` ${inner} `;
  });
  const words = rest
    .replace(/"/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean);
  return { words, phrases };
}

/** The words of a query that can point at an answer, split the way the index splits text. */
function tellingTerms(words: string[]): string[] {
  const tokens = MiniSearch.getDefault('tokenize')(words.join(' ')) as string[];
  return [...new Set(tokens.map((t) => processTerm(t)).filter((t): t is string => !!t && !QUESTION_WORDS.has(t)))];
}

const squash = (s: string): string => s.replace(/\s+/g, ' ').toLowerCase();

const docKey = {
  conversation: (id: string) => `c\u0000${id}`,
  message: (conversationId: string, messageId: string) => `m\u0000${conversationId}\u0000${messageId}`,
  item: (id: string) => `i\u0000${id}`,
};

/**
 * Full-text index over a whole library: conversation titles, every message, and knowledge
 * items (title, content, comment, tags). Prefix matching, light fuzzy matching on longer
 * words, AND between words, and "quoted phrases". When nothing has every word, the closest
 * texts are returned and the result is marked `partial`. Message hits carry the message id so the
 * reader can jump straight to it.
 */
export class LibraryIndex {
  private readonly mini = new MiniSearch<LibraryDoc>({
    idField: 'key',
    fields: ['title', 'text', 'comment', 'tags', 'context'],
    storeFields: ['kind', 'conversationId', 'messageId', 'itemId', 'provider', 'itemType', 'itemProjectId', 'superseded', 'rejected'],
    processTerm,
    searchOptions: {
      boost: { title: 3, tags: 2, text: 1, comment: 1, context: 0.5 },
      prefix: (term) => term.length >= 2,
      fuzzy: (term) => (term.length >= 5 ? 0.2 : false),
      combineWith: 'AND',
    },
  });
  /** Text kept by reference (no copies) for snippets, phrases and titles. */
  private readonly docs = new Map<string, { title: string; text: string; comment: string }>();
  private readonly messageKeys = new Map<string, string[]>();
  private readonly conversations = new Map<string, { title: string; provider: Provider }>();
  private readonly projectsByConversation = new Map<string, Set<string>>();

  /** What each indexed conversation and item looked like, so a later `sync` touches only what changed. */
  private readonly printed = new Map<string, string>();

  constructor(snapshot: LibrarySnapshot) {
    this.sync(snapshot);
  }

  /**
   * Brings the index in line with a snapshot by adding, replacing and removing only what changed.
   * Re-reading the library after one save then costs one chat, not the whole library.
   */
  sync(snapshot: LibrarySnapshot): void {
    for (const _ of this.syncSteps(snapshot)) void _;
  }

  /**
   * `sync` in slices: it waits for the browser between slices (about every `sliceMs`), so building
   * a large index does not freeze the page. Resolves false if `signal` aborted first.
   */
  async syncAsync(snapshot: LibrarySnapshot, opts: { sliceMs?: number; signal?: { aborted: boolean } } = {}): Promise<boolean> {
    const sliceMs = opts.sliceMs ?? 12;
    let sliceStart = performance.now();
    for (const _ of this.syncSteps(snapshot)) {
      void _;
      if (opts.signal?.aborted) return false;
      if (performance.now() - sliceStart >= sliceMs) {
        await new Promise<void>((r) => setTimeout(r, 0));
        sliceStart = performance.now();
      }
    }
    return !opts.signal?.aborted;
  }

  private *syncSteps(snapshot: LibrarySnapshot): Generator<void> {
    const liveConversations = new Set<string>();
    for (const c of snapshot.conversations) {
      liveConversations.add(c.id);
      const key = `c:${c.id}`;
      const print = fingerprint(c);
      if (this.printed.get(key) !== print || !this.conversations.has(c.id)) {
        this.upsertConversation(c);
        this.printed.set(key, print);
        yield;
      }
    }
    for (const key of [...this.printed.keys()]) {
      if (key.startsWith('c:') && !liveConversations.has(key.slice(2))) {
        this.removeConversation(key.slice(2));
        this.printed.delete(key);
      }
    }
    const liveItems = new Set<string>();
    for (const i of snapshot.items) {
      liveItems.add(i.id);
      const key = `i:${i.id}`;
      const print = `${i.updatedAt}|${i.review}|${i.supersededBy ?? ''}|${i.title.length}|${i.content.length}`;
      if (this.printed.get(key) !== print) {
        this.upsertItem(i);
        this.printed.set(key, print);
      }
    }
    for (const key of [...this.printed.keys()]) {
      if (key.startsWith('i:') && !liveItems.has(key.slice(2))) {
        this.removeItem(key.slice(2));
        this.printed.delete(key);
      }
    }
    this.setProjectLinks(snapshot.projectConversations);
  }

  /** Number of indexed documents (conversations + messages + items). */
  get size(): number {
    return this.mini.documentCount;
  }

  /** Replaces the project ↔ conversation links used by the `projectId` filter. */
  setProjectLinks(links: readonly ProjectConversation[]): void {
    this.projectsByConversation.clear();
    for (const l of links) {
      let set = this.projectsByConversation.get(l.conversationId);
      if (!set) this.projectsByConversation.set(l.conversationId, (set = new Set()));
      set.add(l.projectId);
    }
  }

  upsertConversation(c: Conversation): void {
    this.removeConversation(c.id);
    this.conversations.set(c.id, { title: c.title, provider: c.provider });
    const docs: LibraryDoc[] = [];
    const ckey = docKey.conversation(c.id);
    docs.push({
      key: ckey,
      kind: 'conversation',
      title: c.title,
      text: '',
      comment: '',
      tags: '',
      context: '',
      conversationId: c.id,
      provider: c.provider,
    });
    this.docs.set(ckey, { title: c.title, text: '', comment: '' });
    const keys: string[] = [];
    const seen = new Set<string>();
    for (const m of c.messages) {
      if (seen.has(m.id)) continue; // ids are unique in valid data; never index one twice
      seen.add(m.id);
      const key = docKey.message(c.id, m.id);
      keys.push(key);
      docs.push({
        key,
        kind: 'message',
        title: '',
        text: m.content,
        comment: '',
        tags: '',
        context: c.title,
        conversationId: c.id,
        messageId: m.id,
        provider: c.provider,
      });
      this.docs.set(key, { title: c.title, text: m.content, comment: '' });
    }
    this.messageKeys.set(c.id, keys);
    this.mini.addAll(docs);
  }

  removeConversation(id: string): void {
    const ckey = docKey.conversation(id);
    if (this.mini.has(ckey)) this.mini.discard(ckey);
    this.docs.delete(ckey);
    for (const key of this.messageKeys.get(id) ?? []) {
      if (this.mini.has(key)) this.mini.discard(key);
      this.docs.delete(key);
    }
    this.messageKeys.delete(id);
    this.conversations.delete(id);
  }

  upsertItem(i: KnowledgeItem): void {
    this.removeItem(i.id);
    const key = docKey.item(i.id);
    const comment = i.comment ?? '';
    this.mini.add({
      key,
      kind: 'item',
      title: i.title,
      text: i.content,
      comment,
      tags: (i.tags ?? []).join(' '),
      context: '',
      conversationId: i.conversationId,
      itemId: i.id,
      itemType: i.type,
      itemProjectId: i.projectId,
      superseded: Boolean(i.supersededBy),
      rejected: i.review === 'rejected',
    });
    this.docs.set(key, { title: i.title, text: i.content, comment });
  }

  removeItem(id: string): void {
    const key = docKey.item(id);
    if (this.mini.has(key)) this.mini.discard(key);
    this.docs.delete(key);
  }

  search(query: string, opts: LibrarySearchOptions = {}): LibrarySearchResult {
    const { words, phrases } = parseQuery(query);
    if (words.length === 0) return { hits: [], total: 0 };
    const kinds = new Set<HitKind>(opts.itemType ? ['item'] : (opts.kinds ?? HIT_KINDS));
    const limit = Math.max(0, opts.limit ?? DEFAULT_LIMIT);
    const offset = Math.max(0, opts.offset ?? 0);
    const filter = (r: SearchResult) => this.accepts(r as unknown as StoredDoc, kinds, opts);

    const hits = this.toHits(this.mini.search(words.join(' '), { filter }), phrases);
    if (hits.length === 0) {
      const telling = tellingTerms(words);
      if (telling.length > 1 || (telling.length === 1 && words.length > 1)) {
        const matched = (r: SearchResult) => new Set(r.queryTerms).size;
        const close = this.mini
          .search(telling.join(' '), { filter, combineWith: 'OR' })
          .filter((r) => matched(r) >= telling.length / 2)
          .sort((a, b) => matched(b) - matched(a) || b.score - a.score);
        hits.push(...this.toHits(close, phrases));
        if (hits.length) return { hits: hits.slice(offset, offset + limit), total: hits.length, partial: true };
      }
    }
    return { hits: hits.slice(offset, offset + limit), total: hits.length };
  }

  private toHits(results: SearchResult[], phrases: string[]): LibraryHit[] {
    const squashedPhrases = phrases.map(squash);
    const hits: LibraryHit[] = [];
    for (const r of results) {
      const stored = r as unknown as StoredDoc;
      const key = String(r.id);
      // A message must match on its own text, not only on its conversation's title.
      if (stored.kind === 'message' && !Object.values(r.match).some((fields) => fields.includes('text'))) continue;
      const doc = this.docs.get(key);
      if (!doc) continue;
      if (squashedPhrases.length > 0) {
        const hay = squash(stored.kind === 'message' ? doc.text : `${doc.title}\n${doc.text}\n${doc.comment}`);
        if (!squashedPhrases.every((p) => hay.includes(p))) continue;
      }
      hits.push(this.toHit(stored, key, doc, r.score, [...phrases, ...r.terms]));
    }
    return hits;
  }

  private accepts(r: StoredDoc, kinds: Set<HitKind>, opts: LibrarySearchOptions): boolean {
    if (!kinds.has(r.kind)) return false;
    if (r.kind === 'item') {
      if (opts.itemType && r.itemType !== opts.itemType) return false;
      if (!opts.includeSuperseded && r.superseded) return false;
      if (!opts.includeRejected && r.rejected) return false;
    }
    if (opts.conversations && !(r.conversationId && opts.conversations.has(r.conversationId))) return false;
    if (opts.provider) {
      const provider = r.kind === 'item' ? this.providerOf(r.conversationId) : r.provider;
      if (provider !== opts.provider) return false;
    }
    if (opts.projectId) {
      const inProject = r.conversationId !== undefined && this.projectsByConversation.get(r.conversationId)?.has(opts.projectId) === true;
      if (r.kind === 'item') {
        // Same rule as LibraryView.itemsFor: an item's own project wins over its conversation's.
        if (r.itemProjectId ? r.itemProjectId !== opts.projectId : !inProject) return false;
      } else if (!inProject) return false;
    }
    return true;
  }

  private providerOf(conversationId: string | undefined): Provider | undefined {
    return conversationId === undefined ? undefined : this.conversations.get(conversationId)?.provider;
  }

  private toHit(
    r: StoredDoc,
    key: string,
    doc: { title: string; text: string; comment: string },
    score: number,
    terms: string[],
  ): LibraryHit {
    const uniqueTerms = [...new Set(terms)];
    if (r.kind === 'conversation') {
      return { kind: 'conversation', id: r.conversationId ?? key, conversationId: r.conversationId, title: doc.title, score, terms: uniqueTerms, provider: r.provider };
    }
    if (r.kind === 'message') {
      return {
        kind: 'message',
        id: `${r.conversationId}#${r.messageId}`,
        conversationId: r.conversationId,
        messageId: r.messageId,
        title: doc.title,
        snippet: makeSnippet(doc.text, uniqueTerms),
        score,
        terms: uniqueTerms,
        provider: r.provider,
      };
    }
    return {
      kind: 'item',
      id: r.itemId ?? key,
      itemId: r.itemId,
      conversationId: r.conversationId,
      title: doc.title,
      snippet: makeSnippet(doc.text, uniqueTerms) ?? makeSnippet(doc.comment, uniqueTerms),
      score,
      terms: uniqueTerms,
      provider: this.providerOf(r.conversationId),
      itemType: r.itemType,
    };
  }
}
