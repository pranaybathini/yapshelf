import Dexie, { type EntityTable } from 'dexie';
import { sameContent, shouldReplace } from './merge';
import { validateConversation, type Conversation, type Provider } from './schema';

/**
 * Storage lives in the extension's own IndexedDB. Only extension pages and the
 * background worker can open it; content scripts send data to the worker instead.
 */
export class ThreadkeepDB extends Dexie {
  conversations!: EntityTable<Conversation, 'id'>;

  constructor(name = 'threadkeep') {
    super(name);
    this.version(1).stores({
      conversations: 'id, provider, kind, savedAt, updatedAt',
    });
  }
}

let shared: ThreadkeepDB | undefined;
export function getDb(): ThreadkeepDB {
  shared ??= new ThreadkeepDB();
  return shared;
}

export interface SaveSummary {
  added: number;
  updated: number;
  unchanged: number;
}

export interface ConversationSummary {
  id: string;
  provider: Provider;
  kind: Conversation['kind'];
  title: string;
  url?: string;
  createdAt?: number;
  updatedAt?: number;
  savedAt: number;
  messageCount: number;
}

export function summarize(c: Conversation): ConversationSummary {
  return {
    id: c.id,
    provider: c.provider,
    kind: c.kind,
    title: c.title,
    url: c.url,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    savedAt: c.savedAt,
    messageCount: c.messages.length,
  };
}

export class Repository {
  constructor(private readonly db: ThreadkeepDB = getDb()) {}

  /** Validates and saves conversations, keeping the newer copy of any duplicate. */
  async save(input: unknown[]): Promise<SaveSummary> {
    const incoming = input.map((c) => validateConversation(c));
    // Within one batch the later copy wins.
    const byId = new Map<string, Conversation>();
    for (const c of incoming) {
      const prev = byId.get(c.id);
      if (!prev || shouldReplace(prev, c)) byId.set(c.id, c);
    }
    const summary: SaveSummary = { added: 0, updated: 0, unchanged: 0 };
    const all = [...byId.values()];
    const CHUNK = 200;
    for (let i = 0; i < all.length; i += CHUNK) {
      const chunk = all.slice(i, i + CHUNK);
      await this.db.transaction('rw', this.db.conversations, async () => {
        const existing = await this.db.conversations.bulkGet(chunk.map((c) => c.id));
        const toPut: Conversation[] = [];
        chunk.forEach((c, idx) => {
          const prev = existing[idx];
          if (!prev) {
            summary.added++;
            toPut.push(c);
          } else if (!sameContent(prev, c) && shouldReplace(prev, c)) {
            summary.updated++;
            toPut.push(c);
          } else {
            summary.unchanged++;
          }
        });
        if (toPut.length) await this.db.conversations.bulkPut(toPut);
      });
    }
    return summary;
  }

  async get(id: string): Promise<Conversation | undefined> {
    return this.db.conversations.get(id);
  }

  async all(): Promise<Conversation[]> {
    return this.db.conversations.toArray();
  }

  async count(): Promise<number> {
    return this.db.conversations.count();
  }

  async delete(ids: string[]): Promise<void> {
    await this.db.conversations.bulkDelete(ids);
  }

  async clear(): Promise<void> {
    await this.db.conversations.clear();
  }
}
