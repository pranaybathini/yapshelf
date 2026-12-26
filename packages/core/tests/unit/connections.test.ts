import { describe, expect, it } from 'vitest';
import { Connections } from '../../src/connections';
import { itemContentHash, type KnowledgeItem } from '../../src/model';
import { linkTo } from '../../src/notes';
import type { Conversation } from '../../src/schema';
import { sketchLinks } from '../../src/sketches';
import { emptySnapshot, type LibrarySnapshot } from '../../src/snapshot';

const conv = (id: string): Conversation =>
  ({ id: `chatgpt:${id}`, provider: 'chatgpt', kind: 'conversation', sourceId: id, title: `Chat ${id}`, savedAt: 1, messages: [{ id: `${id}-1`, role: 'user', content: 'Hello' }] }) as Conversation;
const item = (id: string, over: Partial<KnowledgeItem> = {}): KnowledgeItem => {
  const content = over.content ?? id;
  return { id, type: 'note', title: id, content, origin: 'user', review: 'approved', contentHash: itemContentHash(over.type ?? 'note', content, over.conversationId), createdAt: 1, updatedAt: 1, ...over };
};
const scene = (elements: unknown[]) => JSON.stringify({ type: 'excalidraw', elements });
const chat = (id: string) => ({ kind: 'conversations' as const, id: `chatgpt:${id}` });
const note = (id: string) => ({ kind: 'notes' as const, id });
const diagram = (id: string) => ({ kind: 'diagrams' as const, id });

/** a and b are linked by hand; a note is about b, points at c and at a diagram; two decisions came from a. */
function library(extra: Partial<LibrarySnapshot> = {}): LibrarySnapshot {
  return {
    ...emptySnapshot(),
    conversations: ['a', 'b', 'c', 'd'].map(conv),
    items: [
      item('plan-note', { conversationId: 'chatgpt:b', content: `See ${linkTo('conversations', 'chatgpt:c', 'c')}, again ${linkTo('conversations', 'chatgpt:c', 'c')} and ${linkTo('diagrams', 'drawing-1', 'map')}` }),
      item('old-choice', { type: 'decision', conversationId: 'chatgpt:a', supersededBy: 'new-choice' }),
      item('new-choice', { type: 'decision', conversationId: 'chatgpt:a', supersedes: 'old-choice' }),
      item('turned-down', { type: 'idea', conversationId: 'chatgpt:a', review: 'rejected' }),
      item('lonely-note', { content: `Dead: ${linkTo('notes', 'long-gone', 'gone')} and myself ${linkTo('notes', 'lonely-note', 'me')}` }),
    ],
    meta: [{ conversationId: 'chatgpt:a', links: ['chatgpt:b', 'chatgpt:gone'], updatedAt: 1 }],
    sketches: [{ id: 'drawing-1', title: 'Map', scene: scene([{ type: 'rectangle', link: 'yapshelf://conversations/chatgpt%3Ad' }]), createdAt: 1, updatedAt: 1 }],
    ...extra,
  };
}

describe('sketchLinks', () => {
  it('reads what the shapes point at, not what was deleted or leads elsewhere', () => {
    expect(
      sketchLinks(scene([{ link: 'yapshelf://notes/plan-note' }, { link: 'https://example.com' }, { link: 'yapshelf://notes/old', isDeleted: true }, null, { link: 7 }])),
    ).toEqual([note('plan-note')]);
    expect(sketchLinks('not a diagram')).toEqual([]);
  });
});

describe('Connections', () => {
  const c = new Connections(library());

  it('goes both ways along a link made by hand', () => {
    expect(c.of(chat('b'))).toContainEqual({ to: chat('a'), reason: 'linked' });
    expect(c.of(chat('a'))).toContainEqual({ to: chat('b'), reason: 'linked' });
  });

  it('follows links in notes and diagrams from either end', () => {
    expect(c.of(note('plan-note'))).toEqual([
      { to: chat('c'), reason: 'points-at' },
      { to: diagram('drawing-1'), reason: 'points-at' },
      { to: chat('b'), reason: 'source' },
    ]);
    expect(c.of(chat('c'))).toEqual([{ to: note('plan-note'), reason: 'pointed-at-by' }]);
    expect(c.of(diagram('drawing-1'))).toEqual([
      { to: chat('d'), reason: 'points-at' },
      { to: note('plan-note'), reason: 'pointed-at-by' },
    ]);
  });

  it('knows what was kept from a chat and which decision replaced which', () => {
    expect(c.of(chat('a')).filter((x) => x.reason === 'kept-from').map((x) => x.to.id)).toEqual(['old-choice', 'new-choice']);
    expect(c.of(note('new-choice'))).toContainEqual({ to: note('old-choice'), reason: 'replaces' });
    expect(c.of(note('old-choice'))).toContainEqual({ to: note('new-choice'), reason: 'replaced-by' });
  });

  it('tells your own note about a chat from what was kept from it', () => {
    expect(c.of(chat('b'))).toContainEqual({ to: note('plan-note'), reason: 'about' });
  });

  it('leaves out what is gone, what was turned down and links to itself', () => {
    expect(c.of(note('lonely-note'))).toEqual([]);
    expect(JSON.stringify(c.of(chat('a')))).not.toMatch(/gone|turned-down/);
    expect(c.of(chat('nobody'))).toEqual([]);
  });

  it('finds what is around several things, once each, links before what was only kept', () => {
    const around = c.around([chat('a'), chat('c')]);
    expect(around.slice(0, 2)).toEqual([
      { to: chat('b'), reason: 'linked', from: chat('a') },
      { to: note('plan-note'), reason: 'pointed-at-by', from: chat('c') },
    ]);
    expect(around.map((x) => x.to.id)).toEqual(['chatgpt:b', 'plan-note', 'old-choice', 'new-choice']);
    expect(c.around([chat('a'), chat('b')]).map((x) => x.to)).not.toContainEqual(chat('b'));
  });
});
