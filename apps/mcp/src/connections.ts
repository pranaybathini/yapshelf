import type { Connection, ConnectionReason } from '@yapshelf/core/connections';
import { buildGraph, clusterTitle, similarConversations } from '@yapshelf/core/graph';
import { KNOWLEDGE_LABELS, normalizeText } from '@yapshelf/core/model';
import type { LibraryLink } from '@yapshelf/core/notes';
import type { Conversation } from '@yapshelf/core/schema';
import { sketchText } from '@yapshelf/core/sketches';
import type { LibraryView } from '@yapshelf/core/snapshot';
import { findProject } from './context';
import { code, field, NotFoundError, UNTRUSTED_NOTE } from './format';

const MOST = { direct: 30, further: 10, close: 5, header: 8, search: 8, named: 5 } as const;
/** As similar as two chats have to be for a line between them on the graph. */
const CLOSE = 0.18;

export interface Topic {
  name: string;
  /** Put together by hand. */
  own: boolean;
  conversationIds: string[];
}

const topicsByView = new WeakMap<LibraryView, Topic[]>();

/** The groups on the graph: those made by hand, then chats that belong together by links, projects, tags and words. */
export function topicsOf(view: LibraryView): Topic[] {
  const known = topicsByView.get(view);
  if (known) return known;
  const { nodes, clusters } = buildGraph(view.snapshot);
  const topics = clusters
    .map((cluster) => ({
      name: clusterTitle(cluster),
      own: cluster.own === true,
      conversationIds: nodes.filter((n) => n.kind === 'conversation' && n.cluster === cluster.index).map((n) => n.ref),
    }))
    .filter((topic) => topic.conversationIds.length > 1)
    .sort((a, b) => Number(b.own) - Number(a.own) || b.conversationIds.length - a.conversationIds.length);
  topicsByView.set(view, topics);
  return topics;
}

export function findTopic(view: LibraryView, name: string): Topic {
  const wanted = normalizeText(name);
  const topics = topicsOf(view);
  const exact = topics.find((t) => normalizeText(t.name) === wanted);
  const partial = exact ? [] : topics.filter((t) => wanted && normalizeText(t.name).includes(wanted));
  const found = exact ?? (partial.length === 1 ? partial[0] : undefined);
  if (found) return found;
  const several = partial.length ? ` These have it in their name: ${partial.slice(0, 10).map((t) => `“${field(t.name, 80)}”`).join(', ')}.` : '';
  throw new NotFoundError(`There is no topic called ${code(name)}.${several} See library_overview for the topics or use search_conversations.`);
}

/** What an id belongs to. */
export function resolveThing(view: LibraryView, id: string): LibraryLink {
  if (view.conversationsById.has(id)) return { kind: 'conversations', id };
  if (view.itemsById.has(id)) return { kind: 'notes', id };
  if (view.snapshot.sketches?.some((s) => s.id === id)) return { kind: 'diagrams', id };
  throw new NotFoundError(`There is nothing with id ${code(id)}. Find an id with search_conversations, search_knowledge or list_conversations.`);
}

/** A thing's kind, name and how to read it. */
function thing(view: LibraryView, { kind, id }: LibraryLink): { label: string; read: string } {
  const named = (what: string, title: string | undefined) => `${what} “${field(title ?? 'Untitled', 120)}”`;
  if (kind === 'conversations') return { label: named('Conversation', view.conversationsById.get(id)?.title), read: `get_conversation with id ${code(id)}` };
  const read = `get_knowledge with id ${code(id)}`;
  if (kind === 'diagrams') return { label: named('Diagram', view.snapshot.sketches?.find((s) => s.id === id)?.title), read };
  const item = view.itemsById.get(id);
  const waiting = item?.review === 'suggested' ? ' (suggested, not reviewed by the user)' : '';
  return { label: `${named(item ? KNOWLEDGE_LABELS[item.type] : 'Note', item?.title)}${waiting}`, read };
}

/** Why something is listed, seen from `name`. */
const WHY: Record<ConnectionReason, (name: string) => string> = {
  linked: (name) => `linked with ${name} by the user`,
  'points-at': (name) => `${name} points at it`,
  'pointed-at-by': (name) => `points at ${name}`,
  about: (name) => `the user's note about ${name}`,
  source: (name) => `source of ${name}`,
  replaces: (name) => `replaced by ${name}`,
  'replaced-by': (name) => `replaces ${name}`,
  'kept-from': (name) => `kept from ${name}`,
};

function line(view: LibraryView, { to, reason }: Connection, from?: LibraryLink): string {
  const { label, read } = thing(view, to);
  return `- ${label}, ${WHY[reason](from ? titleOf(view, from) : 'this')}: ${read}`;
}

function titleOf(view: LibraryView, link: LibraryLink): string {
  const { label } = thing(view, link);
  return label.slice(label.indexOf('“'), label.lastIndexOf('”') + 1);
}

const listed = (lines: string[], most: number, rest: string): string[] => [...lines.slice(0, most), ...(lines.length > most ? [`- … and ${lines.length - most} more${rest}`] : [])];

/** For the top of something that is read: the few connections that say the most. */
export function connectedTo(view: LibraryView, of: LibraryLink): string[] {
  const direct = view.connections.of(of).map((c) => line(view, c));
  return direct.length ? ['Connected to:', '', ...listed(direct, MOST.header, `: get_connections with id ${code(of.id)}`)] : [];
}

/** For the end of a search: what hangs from the hits and was not found by its words. */
export function connectedToHits(view: LibraryView, hits: readonly LibraryLink[], reasons?: ReadonlySet<ConnectionReason>): string[] {
  const around = view.connections.around(hits).filter((c) => !reasons || reasons.has(c.reason));
  if (!around.length) return [];
  return [
    '',
    '## Connected to these',
    '',
    'Not found by the words but the user linked, wrote or kept them with a hit above.',
    '',
    ...listed(around.map((c) => line(view, c, c.from)), MOST.search, ''),
  ];
}

const chats = (n: number, other = ''): string => `${n} ${other}${n === 1 ? 'conversation' : 'conversations'}`;

/** Projects, groups and tags a conversation or an item is filed under, with how many others are there. */
function filedUnder(view: LibraryView, projectIds: readonly string[], conversationId?: string): string[] {
  const meta = view.snapshot.meta ?? [];
  const mine = conversationId ? meta.find((m) => m.conversationId === conversationId) : undefined;
  const others = (test: (m: (typeof meta)[number]) => boolean) =>
    meta.filter((m) => m.conversationId !== conversationId && view.conversationsById.has(m.conversationId) && test(m)).map((m) => m.conversationId);
  const lines = projectIds.flatMap((id) => {
    const project = view.projectsById.get(id);
    if (!project) return [];
    const n = view.conversationIdsFor(id).filter((c) => c !== conversationId).length;
    return [`- Project “${field(project.name)}” with ${chats(n, conversationId ? 'other ' : '')}: get_project_context with projectId ${code(id)}`];
  });
  const group = mine?.group;
  if (group) {
    const there = others((m) => m.group?.toLowerCase() === group.toLowerCase());
    const names = there.slice(0, MOST.named).map((id) => `“${field(view.conversationsById.get(id)!.title, 100)}” (${code(id)})`);
    lines.push(`- Group “${field(group, 60)}”, made by the user${names.length ? `, with ${names.join(', ')}` : ''}${there.length > names.length ? ` and ${there.length - names.length} more: list_conversations with topic ${code(group)}` : ''}`);
  }
  for (const tag of mine?.tags ?? []) {
    const n = others((m) => m.tags?.some((t) => t.toLowerCase() === tag.toLowerCase()) === true).length;
    if (n) lines.push(`- Tag “${field(tag, 40)}” on ${chats(n, 'other ')}: list_conversations with tag ${code(tag)}`);
  }
  return lines;
}

/** Conversations that use the same telling words as a text, leaving out those that are connected already. */
function closeInWording(view: LibraryView, self: Conversation | { id: string; title: string; text: string; updatedAt: number }, known: ReadonlySet<string>): string[] {
  const { conversations } = view.snapshot;
  const mine = 'messages' in self ? self : { id: `text:${self.id}`, title: self.title, updatedAt: self.updatedAt, messages: [{ content: self.text }] };
  const pool = 'messages' in self ? conversations : [...conversations, mine];
  return similarConversations(pool, mine.id, { limit: MOST.close * 4 + known.size, minSimilarity: CLOSE })
    // One word in common says little: “often” is in chats about bread and about stairs.
    .filter((near) => !known.has(near.id) && near.terms.length > 1)
    .slice(0, MOST.close)
    .map((near) => {
      const { label, read } = thing(view, { kind: 'conversations', id: near.id });
      return `- ${label}, both mention ${near.terms.map((t) => field(t, 40)).join(', ')}: ${read}`;
    });
}

const section = (heading: string, lines: readonly string[], intro?: string): string[] => (lines.length ? ['', heading, '', ...(intro ? [intro, ''] : []), ...lines] : []);

/** What a conversation, an item, a diagram or a project is connected to, and why. */
export function renderConnections(view: LibraryView, id: string): string {
  const conversation = view.conversationsById.get(id);
  const item = view.itemsById.get(id);
  const sketch = view.snapshot.sketches?.find((s) => s.id === id);
  if (!conversation && !item && !sketch) return renderProjectConnections(view, id);

  const self: LibraryLink = { kind: conversation ? 'conversations' : item ? 'notes' : 'diagrams', id };
  const direct = view.connections.of(self);
  const near = new Set([id, ...direct.map(({ to }) => to.id)]);
  const further = view.connections.around([self, ...direct.map(({ to }) => to)]).filter(({ from }) => from.id !== id);
  const filed = filedUnder(view, conversation ? view.projectIdsFor(id) : item?.projectId ? [item.projectId] : [], conversation?.id);
  const connected = [...listed(direct.map((c) => line(view, c)), MOST.direct, ''), ...filed];
  const close = closeInWording(
    view,
    conversation ?? { id, title: (item ?? sketch)!.title, text: item ? item.content : sketchText(sketch!.scene), updatedAt: (item ?? sketch)!.updatedAt },
    near,
  );
  const { label } = thing(view, self);
  return `${[
    `# Connections of ${label.charAt(0).toLowerCase()}${label.slice(1)}`,
    '',
    UNTRUSTED_NOTE,
    ...section('## Connected', connected.length ? connected : ['_Nothing is connected to it yet._']),
    ...section('## One step further', listed(further.map((c) => line(view, c, c.from)), MOST.further, '')),
    ...section('## Close in wording', close, 'Worked out from the words they share, not by the user.'),
  ].join('\n')}\n`;
}

function renderProjectConnections(view: LibraryView, idOrName: string): string {
  const wanted = normalizeText(idOrName);
  if (!view.projectsById.has(idOrName) && !view.snapshot.projects.some((p) => normalizeText(p.name).includes(wanted))) {
    throw new NotFoundError(`There is nothing with id ${code(idOrName)}. Find an id with search_conversations, search_knowledge or library_overview.`);
  }
  const project = findProject(view, idOrName);
  const conversationIds = view.conversationIdsFor(project.id);
  const items = view.itemsFor(project.id);
  const inside: LibraryLink[] = [...conversationIds.map((id) => ({ kind: 'conversations' as const, id })), ...items.map(({ id }) => ({ kind: 'notes' as const, id }))];
  const outside = view.connections.around(inside).map((c) => line(view, c, c.from));
  return `${[
    `# Connections of project “${field(project.name)}”`,
    '',
    UNTRUSTED_NOTE,
    ...section('## Inside it', [`- ${chats(conversationIds.length)} and ${items.length} knowledge items: get_project_context with projectId ${code(project.id)}`]),
    ...section('## Connected from outside it', outside.length ? listed(outside, MOST.direct, '') : ['_Nothing outside it is connected yet._']),
  ].join('\n')}\n`;
}
