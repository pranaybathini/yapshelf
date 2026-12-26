import { isNote, linksIn, type LibraryLink } from './notes';
import { sketchLinks } from './sketches';
import type { LibrarySnapshot } from './snapshot';

/**
 * How the things in a library hang together: chats linked by hand, notes and diagrams that point at
 * something, what was kept from a chat, and decisions that replaced each other. Only what the user or
 * the library recorded is in here. Chats that merely use the same words come from `similarConversations`.
 */

/** Seen from one thing: what the other one is to it. The first ones say the most. */
const REASONS = ['linked', 'points-at', 'pointed-at-by', 'about', 'source', 'replaces', 'replaced-by', 'kept-from'] as const;
export type ConnectionReason = (typeof REASONS)[number];

export interface Connection {
  to: LibraryLink;
  reason: ConnectionReason;
}

const keyOf = ({ kind, id }: LibraryLink): string => `${kind}/${id}`;
const byReason = (a: Connection, b: Connection): number => REASONS.indexOf(a.reason) - REASONS.indexOf(b.reason);

/** The first connection to each thing, which after sorting is the one that says the most. */
function onceEach<T extends Connection>(connections: T[]): T[] {
  const seen = new Set<string>();
  return connections.sort(byReason).filter(({ to }) => !seen.has(keyOf(to)) && seen.add(keyOf(to)));
}

export class Connections {
  private readonly byThing = new Map<string, Connection[]>();

  constructor({ conversations, items, meta = [], sketches = [] }: LibrarySnapshot) {
    const kept = items.filter((i) => i.review !== 'rejected');
    const chat = (id: string): LibraryLink => ({ kind: 'conversations', id });
    const note = (id: string): LibraryLink => ({ kind: 'notes', id });
    const there = new Set([...conversations.map((c) => chat(c.id)), ...kept.map((i) => note(i.id)), ...sketches.map((s) => ({ kind: 'diagrams' as const, id: s.id }))].map(keyOf));
    const tie = (a: LibraryLink, b: LibraryLink, bIs: ConnectionReason, aIs: ConnectionReason) => {
      if (keyOf(a) === keyOf(b) || !there.has(keyOf(a)) || !there.has(keyOf(b))) return;
      this.add(a, { to: b, reason: bIs });
      this.add(b, { to: a, reason: aIs });
    };
    for (const m of meta) for (const other of m.links ?? []) tie(chat(m.conversationId), chat(other), 'linked', 'linked');
    for (const item of kept) {
      const self = note(item.id);
      for (const link of linksIn(item.content)) tie(self, link, 'points-at', 'pointed-at-by');
      if (item.conversationId) tie(self, chat(item.conversationId), 'source', isNote(item) ? 'about' : 'kept-from');
      if (item.supersedes) tie(self, note(item.supersedes), 'replaces', 'replaced-by');
    }
    for (const s of sketches) for (const link of sketchLinks(s.scene)) tie({ kind: 'diagrams', id: s.id }, link, 'points-at', 'pointed-at-by');
    for (const [key, all] of this.byThing) this.byThing.set(key, onceEach(all));
  }

  private add(from: LibraryLink, connection: Connection): void {
    const all = this.byThing.get(keyOf(from));
    if (all) all.push(connection);
    else this.byThing.set(keyOf(from), [connection]);
  }

  /** What one thing is connected to. */
  of(thing: LibraryLink): readonly Connection[] {
    return this.byThing.get(keyOf(thing)) ?? [];
  }

  /** What is connected to any of these things and is not one of them, each once, with the thing it hangs from. */
  around(things: readonly LibraryLink[]): (Connection & { from: LibraryLink })[] {
    const inside = new Set(things.map(keyOf));
    return onceEach(things.flatMap((from) => this.of(from).filter(({ to }) => !inside.has(keyOf(to))).map((c) => ({ ...c, from }))));
  }
}
