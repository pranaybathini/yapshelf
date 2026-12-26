import { describe, expect, it } from 'vitest';
import { LibraryIndex, makeSnippet, parseQuery } from '../../src/search';
import type { Conversation } from '../../src/schema';
import type { KnowledgeItem } from '../../src/model';
import { itemContentHash } from '../../src/model';
import type { LibrarySnapshot } from '../../src/snapshot';
import { syntheticLibrary } from '../fixtures/synthetic';

const conv = (id: string, title: string, provider: 'chatgpt' | 'claude', messages: string[]): Conversation => ({
  id: `${provider}:${id}`,
  provider,
  sourceId: id,
  kind: 'conversation',
  title,
  savedAt: 1,
  capturedVia: 'export',
  messages: messages.map((content, i) => ({ id: `${id}-m${i}`, role: i % 2 ? 'assistant' : 'user', content })),
  schemaVersion: 1,
});

const item = (id: string, over: Partial<KnowledgeItem>): KnowledgeItem => {
  const base: KnowledgeItem = {
    id,
    type: 'note',
    title: 'Untitled',
    content: '',
    origin: 'user',
    review: 'approved',
    contentHash: 'x',
    createdAt: 1,
    updatedAt: 1,
    ...over,
  };
  return { ...base, contentHash: itemContentHash(base.type, base.content, base.conversationId) };
};

const lisbon = conv('lis', 'Weekend in Lisbon', 'claude', ['Where should I stay?', 'Alfama is lovely, but steep. Take tram 28.']);
const rust = conv('rs', 'Rust borrow checker', 'chatgpt', ['Why does the borrow checker complain?', 'The value moved into the closure, so ownership moved.']);
const garden = conv('gd', 'Monstera care', 'chatgpt', ['My monstera has yellow leaves', 'Water less often and give it bright indirect light.']);

const snapshot: LibrarySnapshot = {
  conversations: [lisbon, rust, garden],
  projects: [
    { id: 'proj-travel', name: 'Travel', createdAt: 1, updatedAt: 1 },
    { id: 'proj-code1', name: 'Code', createdAt: 1, updatedAt: 1 },
  ],
  projectConversations: [
    { projectId: 'proj-travel', conversationId: lisbon.id, addedAt: 1 },
    { projectId: 'proj-code1', conversationId: rust.id, addedAt: 1 },
  ],
  items: [
    item('item-dec-old', { type: 'decision', title: 'Stay in Baixa', content: 'Book a hotel in Baixa near the tram.', conversationId: lisbon.id, supersededBy: 'item-dec-new' }),
    item('item-dec-new', { type: 'decision', title: 'Stay in Alfama', content: 'Book an Airbnb in Alfama near the tram.', conversationId: lisbon.id, supersedes: 'item-dec-old' }),
    item('item-learn1', { type: 'learning', title: 'Closures move values', content: 'A move closure takes ownership.', conversationId: rust.id, tags: ['ownership'] }),
    item('item-note01', { type: 'note', title: 'Packing list', content: 'Comfortable shoes for the hills.', projectId: 'proj-travel', comment: 'cobblestones everywhere' }),
    item('item-rejct1', { type: 'idea', title: 'Rent a tram', content: 'Rent a whole tram for a party.', conversationId: lisbon.id, review: 'rejected' }),
    item('item-cross1', { type: 'note', title: 'Tram tickets for the team offsite', content: 'Buy tram passes.', conversationId: lisbon.id, projectId: 'proj-code1' }),
  ],
  memoryRevisions: [],
};

describe('parseQuery', () => {
  it('separates quoted phrases from words', () => {
    expect(parseQuery('tram "move closure" alfama')).toEqual({ words: ['tram', 'move', 'closure', 'alfama'], phrases: ['move closure'] });
    expect(parseQuery('  "unterminated phrase ')).toEqual({ words: ['unterminated', 'phrase'], phrases: [] });
    expect(parseQuery('""')).toEqual({ words: [], phrases: [] });
  });
});

describe('LibraryIndex', () => {
  const index = new LibraryIndex(snapshot);

  it('returns nothing for an empty query', () => {
    expect(index.search('   ')).toEqual({ hits: [], total: 0 });
    expect(index.search('the')).toEqual({ hits: [], total: 0 }); // stop words only
  });

  it('finds conversations by title, messages by text, items by content', () => {
    const { hits } = index.search('lisbon');
    expect(hits[0]).toMatchObject({ kind: 'conversation', id: lisbon.id, title: 'Weekend in Lisbon', provider: 'claude' });
    // Title-only matches do not turn every message of the conversation into a hit.
    expect(hits.filter((h) => h.kind === 'message')).toHaveLength(0);

    const msg = index.search('steep').hits.find((h) => h.kind === 'message');
    expect(msg).toMatchObject({ id: `${lisbon.id}#lis-m1`, conversationId: lisbon.id, messageId: 'lis-m1', title: 'Weekend in Lisbon' });
    expect(msg!.snippet).toContain('steep');

    const learning = index.search('closure', { kinds: ['item'] }).hits;
    expect(learning.map((h) => h.id)).toEqual(['item-learn1']);
    expect(learning[0]).toMatchObject({ itemId: 'item-learn1', itemType: 'learning', provider: 'chatgpt', conversationId: rust.id });
  });

  it('matches prefixes and small typos', () => {
    expect(index.search('lisb').hits[0]!.id).toBe(lisbon.id);
    expect(index.search('monsterra').hits.map((h) => h.conversationId)).toContain(garden.id);
  });

  it('finds a message through a misspelled word and still jumps to that message', () => {
    const hit = index.search('alfamma').hits.find((h) => h.kind === 'message');
    expect(hit).toMatchObject({ conversationId: lisbon.id, messageId: 'lis-m1' });
    expect(index.search('xyz').total).toBe(0);
  });

  it('writes snippets without Markdown marks', () => {
    const snip = makeSnippet('## Plan\n\nUse **last writer wins** and `updatedAt` to decide.', ['writer']);
    expect(snip).toBe('Plan\n\nUse last writer wins and updatedAt to decide.'.replace(/\s+/g, ' '));
    expect(snip).not.toMatch(/[*`#]/);
  });

  it('looks for every word first, and lets a message match its conversation title for context', () => {
    expect(index.search('alfama steep').hits.map((h) => h.id)).toEqual([`${lisbon.id}#lis-m1`]);
    expect(index.search('lisbon steep').hits.map((h) => h.id)).toEqual([`${lisbon.id}#lis-m1`]);
    expect(index.search('alfama steep').partial).toBeUndefined();
    expect(index.search('alfama monstera').partial).toBe(true);
  });

  it('supports quoted phrases', () => {
    expect(index.search('"ownership moved"').hits.map((h) => h.id)).toEqual([`${rust.id}#rs-m1`]);
    expect(index.search('"moved ownership"').total).toBe(0);
  });

  it('searches comments and tags of items', () => {
    expect(index.search('cobblestones').hits.map((h) => h.id)).toEqual(['item-note01']);
    expect(index.search('ownership', { kinds: ['item'] }).hits.map((h) => h.id)).toEqual(['item-learn1']);
  });

  it('hides superseded and rejected items unless asked', () => {
    const ids = (q: string, o = {}) => index.search(q, { kinds: ['item'], ...o }).hits.map((h) => h.id).sort();
    expect(ids('tram')).toEqual(['item-cross1', 'item-dec-new']);
    expect(ids('tram', { includeSuperseded: true })).toEqual(['item-cross1', 'item-dec-new', 'item-dec-old']);
    expect(ids('tram', { includeRejected: true })).toEqual(['item-cross1', 'item-dec-new', 'item-rejct1']);
  });

  it('filters by kind, provider, item type and project', () => {
    expect(index.search('tram', { kinds: ['message'] }).hits.every((h) => h.kind === 'message')).toBe(true);
    expect(index.search('moved', { provider: 'claude' }).total).toBe(0);
    expect(index.search('tram', { itemType: 'decision' }).hits.map((h) => h.id)).toEqual(['item-dec-new']);
    const travel = index.search('tram', { projectId: 'proj-travel' }).hits.map((h) => h.id).sort();
    // The decision comes from a Travel conversation; the cross item belongs to Code explicitly.
    expect(travel).toEqual([`${lisbon.id}#lis-m1`, 'item-dec-new'].sort());
    expect(index.search('tram', { projectId: 'proj-code1' }).hits.map((h) => h.id)).toEqual(['item-cross1']);
    expect(index.search('shoes', { projectId: 'proj-travel' }).hits.map((h) => h.id)).toEqual(['item-note01']);
    expect(index.search('shoes', { provider: 'claude' }).total).toBe(0); // no conversation, no provider
  });

  it('pages with limit and offset and reports the total', () => {
    const all = index.search('tram', { includeSuperseded: true, includeRejected: true });
    expect(all.total).toBe(all.hits.length);
    const page = index.search('tram', { includeSuperseded: true, includeRejected: true, limit: 2, offset: 1 });
    expect(page.total).toBe(all.total);
    expect(page.hits.map((h) => h.id)).toEqual(all.hits.slice(1, 3).map((h) => h.id));
    expect(index.search('tram', { limit: 0 }).hits).toEqual([]);
  });

  it('upserts and removes conversations and items incrementally', () => {
    const idx = new LibraryIndex(snapshot);
    const before = idx.size;
    idx.upsertConversation({ ...lisbon, title: 'Porto weekend', messages: [lisbon.messages[0]!] });
    expect(idx.search('porto').hits[0]!.id).toBe(lisbon.id);
    expect(idx.search('lisbon').total).toBe(0);
    expect(idx.search('steep').total).toBe(0); // the removed message is gone
    expect(idx.size).toBe(before - 1);
    // Items of the conversation report the new provider data without being re-added.
    idx.upsertConversation({ ...garden, provider: 'chatgpt' });
    idx.removeConversation(rust.id);
    expect(idx.search('borrow', { kinds: ['conversation', 'message'] }).total).toBe(0);
    expect(idx.search('closure', { kinds: ['item'] }).hits[0]!.provider).toBeUndefined();

    idx.upsertItem({ ...snapshot.items[2]!, title: 'Closures capture by move', supersededBy: undefined });
    expect(idx.search('capture').hits.map((h) => h.id)).toEqual(['item-learn1']);
    idx.upsertItem({ ...snapshot.items[1]!, supersededBy: 'item-zzzzzz' });
    expect(idx.search('airbnb').total).toBe(0);
    idx.removeItem('item-learn1');
    expect(idx.search('capture').total).toBe(0);
    idx.removeItem('missing-id'); // no-op
  });

  it('updates the project filter when links change', () => {
    const idx = new LibraryIndex(snapshot);
    expect(idx.search('monstera', { projectId: 'proj-travel' }).total).toBe(0);
    idx.setProjectLinks([{ projectId: 'proj-travel', conversationId: garden.id, addedAt: 2 }]);
    expect(idx.search('monstera', { projectId: 'proj-travel' }).total).toBeGreaterThan(0);
  });

  it('agrees with a brute-force scan on a synthetic library', () => {
    const lib = syntheticLibrary({ conversations: 60, messagesPerConversation: 6, items: 150, projects: 3, seed: 3 });
    const idx = new LibraryIndex(lib);
    const word = 'vacuum';
    const expected = lib.conversations.flatMap((c) =>
      c.messages.filter((m) => /\bvacuum/i.test(m.content)).map((m) => `${c.id}#${m.id}`),
    );
    const got = idx.search(word, { kinds: ['message'], limit: 10_000 }).hits.map((h) => h.id);
    expect(new Set(got)).toEqual(new Set(expected));
  });
});

describe('a search in which no text has every word', () => {
  const snapshot: LibrarySnapshot = {
    conversations: [
      conv('top', 'Countertops: quartz or marble', 'chatgpt', ['Quartz or marble for a busy kitchen?', 'Quartz. Marble stains.']),
      conv('err', 'Error handling', 'chatgpt', ['Should I use thiserror?', 'thiserror in libraries.', 'And in binaries?', 'anyhow there.']),
      lisbon,
    ],
    projects: [],
    projectConversations: [],
    items: [item('dec', { type: 'decision', title: 'Quartz for the countertop', content: 'It does not stain.' })],
    memoryRevisions: [],
    activity: [],
  };
  const index = new LibraryIndex(snapshot);
  const titles = (q: string) => index.search(q).hits.map((h) => h.title);

  it('answers a question by its telling words, closest match first, and says so', () => {
    const result = index.search('which countertop did we choose, quartz?');
    expect(result.partial).toBe(true);
    expect(result.hits[0]!.title).toMatch(/quartz/i);
    expect(result.total).toBe(result.hits.length);
    expect(titles('thiserror vs anyhow').every((t) => t === 'Error handling')).toBe(true);
    expect(titles('thiserror vs anyhow')).not.toHaveLength(0);
  });

  it('leaves out texts with fewer than half of the telling words', () => {
    expect(titles('quartz busy kitchen tram')).toEqual(['Countertops: quartz or marble']);
    expect(index.search('tram ferry harbour lighthouse museum')).toMatchObject({ hits: [], total: 0 });
  });

  it('does not loosen a search that has full matches, a single word, or a quoted phrase', () => {
    expect(index.search('quartz stains').partial).toBeUndefined();
    expect(index.search('zanzibar')).toEqual({ hits: [], total: 0 });
    expect(index.search('how did we do')).toEqual({ hits: [], total: 0 });
    expect(index.search('"marble or quartz" kitchen').hits).toEqual([]);
  });

  it('keeps the filters', () => {
    expect(index.search('which countertop, quartz or tram', { provider: 'claude', kinds: ['message'] }).hits.map((h) => h.title)).not.toContain('Countertops: quartz or marble');
    expect(index.search('which quartz countertop did we choose', { kinds: ['item'] }).hits.map((h) => h.itemId)).toEqual(['dec']);
  });
});
