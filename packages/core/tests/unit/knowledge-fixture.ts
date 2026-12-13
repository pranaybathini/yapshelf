import { makeAnchor } from '../../src/anchors';
import { itemContentHash, type KnowledgeItem, type Project } from '../../src/model';
import type { Conversation } from '../../src/schema';
import { LibraryView, type LibrarySnapshot } from '../../src/snapshot';

export const DAY = 86_400_000;
export const T0 = Date.UTC(2026, 2, 1);

export function conv(id: string, title: string, provider: 'chatgpt' | 'claude', messages: string[], at = T0): Conversation {
  return {
    id: `${provider}:${id}`,
    provider,
    sourceId: id,
    kind: 'conversation',
    title,
    url: provider === 'claude' ? `https://claude.ai/chat/${id}` : `https://chatgpt.com/c/${id}`,
    createdAt: at,
    updatedAt: at,
    savedAt: at,
    capturedVia: 'export',
    messages: messages.map((content, i) => ({ id: `${id}-m${i}`, role: i % 2 ? 'assistant' : 'user', content })),
    schemaVersion: 1,
  };
}

export function item(id: string, over: Partial<KnowledgeItem> & Pick<KnowledgeItem, 'type' | 'title'>): KnowledgeItem {
  const base: KnowledgeItem = {
    id,
    content: over.title,
    origin: 'user',
    review: 'approved',
    contentHash: 'x',
    createdAt: T0,
    updatedAt: T0,
    ...over,
  };
  return { ...base, contentHash: itemContentHash(base.type, base.content, base.conversationId) };
}

export function anchored(c: Conversation, messageIndex: number, passage?: string): Pick<KnowledgeItem, 'conversationId' | 'anchor'> {
  return { conversationId: c.id, anchor: makeAnchor(c.messages[messageIndex]!, passage) };
}

export function project(id: string, name: string, memory?: string): Project {
  return { id, name, ...(memory ? { memory } : {}), createdAt: T0, updatedAt: T0 };
}

export function view(s: Partial<LibrarySnapshot>): LibraryView {
  return new LibraryView({ conversations: [], projects: [], projectConversations: [], items: [], memoryRevisions: [], ...s });
}
