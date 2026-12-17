import type { LibraryHit } from './search';
import type { Conversation } from './schema';
import type { KnowledgeItem } from './model';

export const scopes = ['All results', 'Titles', 'My messages', 'Answers', 'Code', 'Links', 'Images', 'Knowledge'] as const;
export type Scope = (typeof scopes)[number];
export function narrowHits(hits: LibraryHit[], scope: Scope, chats: Map<string, Conversation>, items: KnowledgeItem[]) {
  if (scope === 'All results') return hits;
  if (scope === 'Titles') return hits.filter((h) => h.kind === 'conversation');
  if (scope === 'Knowledge') return hits.filter((h) => h.kind === 'item');
  const messages = new Map<string, Map<string, Conversation['messages'][number]>>();
  const content = new Map(items.map((i) => [i.id, i.content]));
  return hits.filter((hit) => {
    const id = hit.conversationId;
    if (id && !messages.has(id)) messages.set(id, new Map(chats.get(id)?.messages.map((m) => [m.id, m])));
    const msg = id && hit.messageId ? messages.get(id)?.get(hit.messageId) : undefined;
    if (scope === 'Answers') return msg?.role === 'assistant';
    if (scope === 'My messages') return msg?.role === 'user';
    const text = msg?.content ?? content.get(hit.id) ?? '';
    if (scope === 'Images') return /!\[[^\]]*\]\(/.test(text);
    if (scope === 'Links') return /https?:\/\//i.test(text);
    return /(?:^|\n)\s*(?:```|~~~)|`[^`\n]+`/.test(text);
  });
}
