import type { FolderFilter, ConversationMeta, KnowledgeItem } from './model';
import type { Conversation } from './schema';

/** What a folder filter needs to know besides the conversation itself. */
export interface FolderContext {
  meta: ReadonlyMap<string, ConversationMeta>;
  /** Project ids a conversation is in. */
  projectsOf: (conversationId: string) => readonly string[];
  /** Highlights (items with an anchor) per conversation. */
  itemsOf: (conversationId: string) => readonly KnowledgeItem[];
}

export const NO_PROJECT = 'none';

/** True when the filter changes nothing: the folder would show the whole active library. */
export function isEmptyFilter(f: FolderFilter): boolean {
  return !f.text?.trim() && !f.provider && !f.projectId && !f.tag && !f.favorites && !f.withHighlights && !f.archived;
}

/** Whether one conversation belongs in the folder. Archived conversations only show when asked for. */
export function matchesFolder(c: Conversation, f: FolderFilter, ctx: FolderContext): boolean {
  const m = ctx.meta.get(c.id);
  if ((m?.archivedAt !== undefined) !== Boolean(f.archived)) return false;
  if (f.provider === 'clips' ? c.kind !== 'clip' : f.provider ? c.provider !== f.provider || c.kind !== 'conversation' : false) return false;
  if (f.favorites && m?.favoritedAt === undefined) return false;
  if (f.tag && !(m?.tags ?? []).some((t) => t.toLowerCase() === f.tag!.toLowerCase())) return false;
  if (f.projectId) {
    const projects = ctx.projectsOf(c.id);
    if (f.projectId === NO_PROJECT ? projects.length > 0 : !projects.includes(f.projectId)) return false;
  }
  if (f.withHighlights && !ctx.itemsOf(c.id).some((i) => i.anchor && i.review !== 'rejected')) return false;
  const text = f.text?.trim().toLowerCase();
  if (text && !c.title.toLowerCase().includes(text)) return false;
  return true;
}
