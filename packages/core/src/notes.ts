import { deriveTitle, type KnowledgeItem } from './model';

/**
 * Notes are knowledge items of the type `note` that you wrote yourself, so search, projects, backups
 * and AI apps treat them like everything else you know. A note can point at a chat, another note or a
 * diagram with an ordinary Markdown link. The address is the one the MCP server uses for the same
 * thing, so an AI app that reads the note can follow it.
 */

export const LINK_KINDS = ['conversations', 'notes', 'diagrams'] as const;
export type LinkKind = (typeof LINK_KINDS)[number];
export interface LibraryLink {
  kind: LinkKind;
  id: string;
}

const ADDRESS = /^yapshelf:\/\/(conversations|notes|diagrams)\/([^/?#\s]+)$/;
const IN_TEXT = /\]\((yapshelf:\/\/[a-z]+\/[^\s()]+)\)/g;

/** What an address points at, or undefined when it is not one of ours. */
export function parseLink(href: string): LibraryLink | undefined {
  const [, kind, id] = ADDRESS.exec(href.trim()) ?? [];
  if (!kind || !id) return undefined;
  try {
    return { kind: kind as LinkKind, id: decodeURIComponent(id) };
  } catch {
    return undefined;
  }
}

/** A Markdown link to something in the library. Round brackets would end the address early. */
export function linkTo(kind: LinkKind, id: string, title: string): string {
  const words = title.replace(/[[\]\\`*_<>]/g, '').replace(/\s+/g, ' ').trim();
  const address = encodeURIComponent(id).replace(/[()]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
  return `[${words || 'Untitled'}](yapshelf://${kind}/${address})`;
}

/** Everything in the library that a note points at, in order. */
export function linksIn(markdown: string): LibraryLink[] {
  return [...markdown.matchAll(IN_TEXT)].map((m) => parseLink(m[1]!)).filter((link) => link !== undefined);
}

/** The name of a note without one: its first line, without list marks and the addresses of links. */
export const titleOfNote = (content: string): string =>
  deriveTitle(content.replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, '$1').replace(/^\s*(?:[-+]|\d+[.)])\s+(?:\[[ x]\]\s+)?/gim, ''));

/** True for a note of your own: not a highlight, and nothing that still waits for your review. */
export const isNote = (item: KnowledgeItem): boolean => item.type === 'note' && !item.anchor && item.review === 'approved';

/** The notes that were written about a chat or point at it. */
export function notesAbout(items: readonly KnowledgeItem[], conversationId: string): KnowledgeItem[] {
  return items.filter(
    (i) => isNote(i) && (i.conversationId === conversationId || linksIn(i.content).some((l) => l.kind === 'conversations' && l.id === conversationId)),
  );
}
