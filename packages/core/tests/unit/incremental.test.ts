import { describe, expect, it } from 'vitest';
import { ConversationCache, fingerprint } from '../../src/memo';
import { buildGraph, similarConversations } from '../../src/graph';
import { LibraryIndex } from '../../src/search';
import { libraryStats } from '../../src/stats';
import { syntheticLibrary } from '../fixtures/synthetic';

const lib = syntheticLibrary({ conversations: 40, messagesPerConversation: 8, items: 60, projects: 3, seed: 5 });
const clone = <T,>(x: T): T => structuredClone(x);

describe('LibraryIndex.sync', () => {
  it('answers the same as a fresh index after adds, changes and removals', () => {
    const live = new LibraryIndex(lib);
    const next = clone(lib);
    const target = next.conversations[2]!;
    target.messages.push({ id: 'new-1', role: 'user', content: 'quokkaterminal unique phrase' });
    target.savedAt += 5;
    next.conversations.splice(7, 1);
    next.items.splice(0, 3);
    live.sync(next);
    const fresh = new LibraryIndex(next);

    expect(live.size).toBe(fresh.size);
    for (const q of ['quokkaterminal', target.title.split(' ')[0]!, 'index', 'decision']) {
      const ids = (r: ReturnType<typeof live.search>) => r.hits.map((h) => `${h.kind}:${h.conversationId}:${h.messageId ?? h.itemId ?? ''}`);
      // Same results; two near-tied scores can swap places because removed documents leave term statistics behind until vacuumed.
      expect(ids(live.search(q)).sort()).toEqual(ids(fresh.search(q)).sort());
    }
    expect(live.search('quokkaterminal').total).toBe(1);
    expect(live.search(lib.conversations[7]!.title).hits.every((h) => h.conversationId !== lib.conversations[7]!.id)).toBe(true);
  });

  it('does no work when nothing changed', () => {
    const live = new LibraryIndex(lib);
    let calls = 0;
    const original = live.upsertConversation.bind(live);
    live.upsertConversation = (c) => {
      calls++;
      original(c);
    };
    live.sync(clone(lib));
    expect(calls).toBe(0);
    const changed = clone(lib);
    changed.conversations[0]!.savedAt += 1;
    live.sync(changed);
    expect(calls).toBe(1);
  });

  it('syncAsync gives the same index, yields to the page, and stops when aborted', async () => {
    const live = new LibraryIndex({ ...lib, conversations: [], items: [] });
    let yields = 0;
    const timer = setInterval(() => yields++, 0);
    expect(await live.syncAsync(lib, { sliceMs: 0 })).toBe(true);
    clearInterval(timer);
    expect(live.size).toBe(new LibraryIndex(lib).size);
    expect(yields).toBeGreaterThan(0);

    const fresh = new LibraryIndex({ ...lib, conversations: [], items: [] });
    const token = { aborted: true };
    expect(await fresh.syncAsync(lib, { signal: token })).toBe(false);
  });
});

describe('per-conversation caches', () => {
  it('fingerprint notices content that changed without a new save time, message count or length', () => {
    const base = { id: 'c', title: 'T', savedAt: 5, updatedAt: 9, messages: [{ id: 'a', content: 'x'.repeat(300) }, { id: 'b', content: 'hello world, same length' }] };
    const edit = (i: number, content: string) => ({ ...base, messages: base.messages.map((m, j) => (j === i ? { ...m, content } : m)) });
    // Same length in every case, so only the text itself differs: start, middle, end of a message, and an earlier message.
    expect(fingerprint(edit(1, 'jello world, same length'))).not.toBe(fingerprint(base));
    expect(fingerprint(edit(1, 'hello world, same lengtH'))).not.toBe(fingerprint(base));
    expect(fingerprint(edit(0, 'x'.repeat(150) + 'y' + 'x'.repeat(149)))).not.toBe(fingerprint(base));
    expect(fingerprint(edit(0, 'y' + 'x'.repeat(299)))).not.toBe(fingerprint(base));
  });

  it('fingerprint changes when a chat gains a message or is saved again, not when objects are merely re-read', () => {
    const c = lib.conversations[0]!;
    expect(fingerprint(clone(c))).toBe(fingerprint(c));
    expect(fingerprint({ ...c, savedAt: c.savedAt + 1 })).not.toBe(fingerprint(c));
    expect(fingerprint({ ...c, messages: [...c.messages, { id: 'x', role: 'user' as const, content: 'y' }] })).not.toBe(fingerprint(c));
  });

  it('reuses a value until the chat changes, and forgets removed chats', () => {
    const cache = new ConversationCache<number>();
    let computed = 0;
    const c = lib.conversations[0]!;
    cache.get(clone(c), () => ++computed);
    cache.get(clone(c), () => ++computed);
    expect(computed).toBe(1);
    cache.get({ ...clone(c), savedAt: c.savedAt + 1 }, () => ++computed);
    expect(computed).toBe(2);
    cache.retain(new Set());
    expect(cache.size).toBe(0);
  });

  it('never trusts a conversation without a save time', () => {
    const cache = new ConversationCache<number>();
    let computed = 0;
    const plain = { id: 'a', title: 't', messages: [{ content: 'x' }] };
    cache.get(plain, () => ++computed);
    cache.get(plain, () => ++computed);
    expect(computed).toBe(2);
  });

  it('gives the same stats, graph and neighbours as without caches after a change', () => {
    const before = libraryStats(lib.conversations, { now: 0 });
    const changed = clone(lib.conversations);
    changed[3]!.messages.push({ id: 'zz', role: 'user', content: 'kubernetes kubernetes kubernetes operators' });
    changed[3]!.savedAt += 1;
    const after = libraryStats(changed, { now: 0 });
    expect(after.messages).toBe(before.messages + 1);
    expect(after.words).toBeGreaterThan(before.words);
    // A cold recount of the same data must agree with the cached result.
    const cold = libraryStats(clone(changed).map((c) => ({ ...c, savedAt: c.savedAt + 1_000_000 })), { now: 0 });
    expect(cold.words).toBe(after.words);
    expect(cold.tokens).toBe(after.tokens);
    expect(cold.topTerms).toEqual(after.topTerms);

    const g1 = buildGraph({ ...lib, conversations: changed });
    const g2 = buildGraph({ ...lib, conversations: changed.map((c) => ({ ...c, savedAt: c.savedAt + 2_000_000 })) });
    expect(g2.edges.length).toBe(g1.edges.length);
    expect(similarConversations(changed, changed[3]!.id)).toEqual(similarConversations(changed.map((c) => ({ ...c, savedAt: c.savedAt + 3_000_000 })), changed[3]!.id));
  });
});
