import { describe, expect, it } from 'vitest';
import { makeAnchor } from '@yapshelf/core/anchors';
import { itemContentHash, type KnowledgeItem } from '@yapshelf/core/model';
import { LibraryView, emptySnapshot } from '@yapshelf/core/snapshot';
import { buildContext } from '../src/data/context-adapter';
import { currentDecisions } from '../src/data/decisions';
import { placeHighlights } from '../src/data/highlights';
import { createSearchIndex } from '../src/data/search-adapter';
import { passageFromSelection, type SelectionLike } from '../src/data/selection';
import { displayQuote, excerptOf, shortName } from '../src/format';
import { href, parseHash, type Route } from '../src/router';
import { fixtureConversations } from './helpers';

function item(partial: Partial<KnowledgeItem> & Pick<KnowledgeItem, 'id' | 'type'>): KnowledgeItem {
  return {
    title: partial.id,
    content: partial.id,
    origin: 'user',
    review: 'approved',
    contentHash: itemContentHash(partial.type, partial.id),
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  };
}

describe('passageFromSelection', () => {
  function dom() {
    const root = document.createElement('div');
    root.innerHTML = `
      <section data-message-id="m1"><p>First <strong>bold</strong> message</p></section>
      <section data-message-id="m2"><p>Second message</p></section>`;
    document.body.append(root);
    const [p1, p2] = root.querySelectorAll('p');
    return { root, t1: p1!.firstChild!, bold: p1!.querySelector('strong')!.firstChild!, t2: p2!.firstChild! };
  }
  const sel = (anchorNode: Node | null, focusNode: Node | null, text: string, isCollapsed = false): SelectionLike => ({
    anchorNode,
    focusNode,
    isCollapsed,
    toString: () => text,
  });

  it('returns the message id and trimmed passage for a selection inside one message', () => {
    const { root, t1, bold } = dom();
    expect(passageFromSelection(sel(t1, bold, '  First bold  '), root)).toEqual({ ok: true, messageId: 'm1', passage: 'First bold' });
  });

  it('refuses selections across messages, outside the reader, or empty ones', () => {
    const { root, t1, t2 } = dom();
    expect(passageFromSelection(sel(t1, t2, 'First … Second'), root)).toMatchObject({ ok: false, reason: 'multiple-messages' });
    const outside = document.createTextNode('elsewhere');
    document.body.append(outside);
    expect(passageFromSelection(sel(outside, outside, 'elsewhere'), root)).toMatchObject({ ok: false, reason: 'outside' });
    expect(passageFromSelection(sel(t1, t1, '', true), root)).toMatchObject({ ok: false, reason: 'empty' });
    expect(passageFromSelection(null, root)).toMatchObject({ ok: false, reason: 'empty' });
  });

  it('refuses passages longer than the quote limit', () => {
    const { root, t1 } = dom();
    expect(passageFromSelection(sel(t1, t1, 'x'.repeat(20_001)), root)).toMatchObject({ ok: false, reason: 'too-long' });
  });
});

describe('router', () => {
  it('round-trips routes through the hash', () => {
    const routes: Route[] = [
      { name: 'home' },
      { name: 'conversations', id: 'chatgpt:a/b c', messageId: 'msg 1' },
      { name: 'projects' },
      { name: 'project', id: 'p1', tab: 'decisions' },
      { name: 'project', id: 'p1', tab: 'overview' },
      { name: 'knowledge', queue: true },
      { name: 'knowledge', id: 'i1' },
      { name: 'search', q: 'rust & borrow' },
      { name: 'settings' },
      { name: 'connections' },
    ];
    for (const r of routes) {
      const parsed = parseHash(href(r));
      expect(parsed).toMatchObject(r);
    }
    expect(parseHash('#/nope')).toEqual({ name: 'notFound' });
    expect(parseHash('#/projects/p1/bogus')).toEqual({ name: 'project', id: 'p1', tab: 'overview' });
    expect(parseHash('#/conversations/%E0%A4%A')).toMatchObject({ name: 'conversations', id: undefined });
  });
});

describe('decisions', () => {
  it('groups history oldest to newest and hides replaced and rejected decisions', () => {
    const a = item({ id: 'a', type: 'decision', supersededBy: 'b', updatedAt: 1 });
    const b = item({ id: 'b', type: 'decision', supersedes: 'a', supersededBy: 'c', updatedAt: 2 });
    const c = item({ id: 'c', type: 'decision', supersedes: 'b', updatedAt: 3 });
    const d = item({ id: 'd', type: 'decision', updatedAt: 4 });
    const r = item({ id: 'r', type: 'decision', review: 'rejected' });
    const n = item({ id: 'n', type: 'note' });
    const entries = currentDecisions([a, b, c, d, r, n]);
    expect(entries.map((e) => e.item.id)).toEqual(['d', 'c']);
    expect(entries[1]!.history.map((h) => h.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('placeHighlights', () => {
  it('places passages inline, whole messages as blocks, and lists missing sources', () => {
    const c = fixtureConversations().find((x) => x.messages.length >= 2)!;
    const [m1, m2] = c.messages;
    const passage = m2!.content.slice(0, 12);
    const items = [
      item({ id: 'p', type: 'idea', conversationId: c.id, anchor: makeAnchor(m2!, passage) }),
      item({ id: 'w', type: 'note', conversationId: c.id, anchor: makeAnchor(m1!) }),
      item({ id: 'gone', type: 'question', conversationId: c.id, anchor: { ...makeAnchor(m1!, 'zzz'), messageId: 'missing', quote: 'not in this conversation' } }),
      item({ id: 'old', type: 'note', conversationId: c.id, anchor: { ...makeAnchor(m1!), sourceStatus: 'unavailable' } }),
      item({ id: 'rej', type: 'idea', review: 'rejected', conversationId: c.id, anchor: makeAnchor(m1!) }),
    ];
    const placed = placeHighlights(c, items);
    expect(placed.marksByMessage.get(m2!.id)?.map((s) => s.id)).toEqual(['p']);
    expect(placed.wholeMessage.get(m1!.id)?.map((i) => i.id)).toEqual(['w']);
    expect(placed.unavailable.map((i) => i.id).sort()).toEqual(['gone', 'old']);
  });

  it('displayQuote strips Markdown marks so quotes match rendered text', () => {
    expect(displayQuote('Use **Postgres** and `jsonb`, see [docs](https://x.example)')).toBe('Use Postgres and jsonb, see docs');
  });
});

describe('search adapter (fallback)', () => {
  it('finds conversations and filters by provider and project', () => {
    const conversations = fixtureConversations();
    const snap = { ...emptySnapshot(), conversations };
    const rust = conversations.find((c) => c.title.includes('Rust'))!;
    const index = createSearchIndex(snap);
    const hits = index.search('borrow');
    expect(hits.hits[0]).toMatchObject({ kind: 'conversation', id: rust.id, provider: 'chatgpt' });
    expect(index.search('borrow', { provider: 'claude' }).total).toBe(0);
    const withProject = createSearchIndex({
      ...snap,
      projects: [{ id: 'project-1', name: 'P', createdAt: 1, updatedAt: 1 }],
      projectConversations: [{ projectId: 'project-1', conversationId: rust.id, addedAt: 1 }],
    });
    expect(withProject.search('lisbon', { projectId: 'project-1' }).total).toBe(0);
    expect(withProject.search('borrow', { projectId: 'project-1' }).total).toBe(1);
    expect(index.search('borrow', { kinds: ['item'] }).total).toBe(0);
  });
});

describe('context adapter', () => {
  it('includes memory, current approved decisions and open questions, and respects maxChars', () => {
    const conversations = fixtureConversations();
    const snap = {
      ...emptySnapshot(),
      conversations,
      projects: [{ id: 'project-1', name: 'Trip', memory: 'We travel in May.', createdAt: 1, updatedAt: 1 }],
      projectConversations: [{ projectId: 'project-1', conversationId: conversations[0]!.id, addedAt: 1 }],
      items: [
        item({ id: 'd-old', type: 'decision', projectId: 'project-1', title: 'Fly TAP', supersededBy: 'd-new' }),
        item({ id: 'd-new', type: 'decision', projectId: 'project-1', title: 'Take the train', supersedes: 'd-old' }),
        item({ id: 'q', type: 'question', projectId: 'project-1', title: 'Which hotel?', status: 'open' }),
        item({ id: 's', type: 'decision', projectId: 'project-1', title: 'Suggested only', review: 'suggested' }),
      ],
    };
    const view = new LibraryView(snap);
    const pkg = buildContext(view, { projectId: 'project-1' });
    expect(pkg.markdown).toContain('We travel in May.');
    expect(pkg.markdown).toContain('Take the train');
    // The replaced decision appears only as history of the current one, never as current.
    expect(pkg.itemIds).not.toContain('d-old');
    expect(pkg.markdown).not.toContain('Suggested only');
    expect(pkg.markdown).toContain('Which hotel?');
    expect(pkg.sources).toHaveLength(1);
    expect(pkg.itemIds.sort()).toEqual(['d-new', 'q']);
    const small = buildContext(view, { projectId: 'project-1', transcripts: 'full', maxChars: 700 });
    expect(small.truncated).toBe(true);
    expect(small.chars).toBeLessThanOrEqual(700);
    const bare = buildContext(view, { projectId: 'project-1', includeMemory: false, includeDecisions: false, includeOpenQuestions: false });
    expect(bare.markdown).not.toContain('We travel in May.');
    expect(bare.itemIds).toEqual([]);
  });
});

describe('shortName', () => {
  it('keeps the start and the file type of a long name', () => {
    const name = `${'fd8d1f2e1326b97788635d20'.repeat(4)}-2026-12-14-19-11-32.zip`;
    expect(shortName(name)).toHaveLength(44);
    expect(shortName(name)).toMatch(/^fd8d1f2e1326b977.*….*32\.zip$/);
    expect(shortName('chats.zip')).toBe('chats.zip');
  });
});

describe('excerptOf', () => {
  const said = (...content: string[]) => ({ messages: content.map((text, i) => ({ id: String(i), role: 'user' as const, content: text })) });
  it('passes over a message with nothing but a picture and cuts long text', () => {
    expect(excerptOf(said('[image](https://files.example.com/a.png?x=1)', '**Second** message'))).toBe('Second message');
    expect(excerptOf(said('word '.repeat(200)), 20)).toBe('word word word word…');
    expect(excerptOf(said('![a](https://files.example.com/' + 'x'.repeat(5000)))).toBe('');
  });
});
