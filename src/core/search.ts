import MiniSearch from 'minisearch';
import type { Conversation, Provider } from './schema';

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
export function makeSnippet(text: string, terms: string[], radius = 80): string | undefined {
  if (!text) return undefined;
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
