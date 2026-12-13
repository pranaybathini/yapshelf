import { describe, expect, it } from 'vitest';
import { syntheticLibrary, mulberry32 } from '../fixtures/synthetic';
import { conversationSchema } from '../../src/schema';
import { knowledgeItemSchema, projectConversationSchema, projectSchema } from '../../src/model';
import { resolveAnchor } from '../../src/anchors';

describe('syntheticLibrary', () => {
  const opts = { conversations: 40, messagesPerConversation: 8, items: 120, projects: 4, seed: 7 };
  const lib = syntheticLibrary(opts);

  it('is deterministic for a seed and differs between seeds', () => {
    expect(JSON.stringify(syntheticLibrary(opts))).toBe(JSON.stringify(lib));
    expect(JSON.stringify(syntheticLibrary({ ...opts, seed: 8 }))).not.toBe(JSON.stringify(lib));
    const a = mulberry32(1);
    const b = mulberry32(1);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('has the requested sizes', () => {
    expect(lib.conversations).toHaveLength(40);
    expect(lib.conversations.every((c) => c.messages.length === 8)).toBe(true);
    expect(lib.items).toHaveLength(120);
    expect(lib.projects).toHaveLength(4);
  });

  it('produces rows that pass the real schemas', () => {
    for (const c of lib.conversations) expect(conversationSchema.safeParse(c).success).toBe(true);
    for (const p of lib.projects) expect(projectSchema.safeParse(p).success).toBe(true);
    for (const pc of lib.projectConversations) expect(projectConversationSchema.safeParse(pc).success).toBe(true);
    for (const i of lib.items) expect(knowledgeItemSchema.safeParse(i).success, JSON.stringify(i)).toBe(true);
  });

  it('includes both providers, code blocks, anchors that resolve, and decision chains', () => {
    expect(new Set(lib.conversations.map((c) => c.provider)).size).toBe(2);
    expect(lib.conversations.some((c) => c.messages.some((m) => m.content.includes('```')))).toBe(true);
    const byId = new Map(lib.conversations.map((c) => [c.id, c]));
    const anchored = lib.items.filter((i) => i.anchor);
    expect(anchored.length).toBeGreaterThan(10);
    for (const i of anchored) expect(resolveAnchor(i.anchor!, byId.get(i.conversationId!)!).match).toBe('id');
    const chained = lib.items.filter((i) => i.supersededBy);
    expect(chained.length).toBeGreaterThan(0);
    const ids = new Map(lib.items.map((i) => [i.id, i]));
    for (const i of chained) expect(ids.get(i.supersededBy!)!.supersedes).toBe(i.id);
  });
});
