import { resolveAnchor } from '@yapshelf/core/anchors';
import { conversationId, SCHEMA_VERSION } from '@yapshelf/core/schema';
import { buildDemoConversations, DEMO_TAG, hasDemoData, isDemoConversationId, removeDemoLibrary, seedDemoLibrary } from '../../src/app/demo';
import { DEMO_CONVERSATIONS, DEMO_ITEMS, DEMO_PROJECTS } from '../../src/app/demo-data';
import { freshRepo } from './helpers';

const NOW = Date.UTC(2026, 11, 13, 12);

describe('demo data', () => {
  it('is a small, realistic library across ChatGPT and Claude', () => {
    expect(DEMO_CONVERSATIONS.length).toBeGreaterThanOrEqual(8);
    expect(DEMO_CONVERSATIONS.length).toBeLessThanOrEqual(12);
    expect(new Set(DEMO_CONVERSATIONS.map((c) => c.provider))).toEqual(new Set(['chatgpt', 'claude']));
    expect(DEMO_PROJECTS.length).toBeGreaterThanOrEqual(2);
    expect(DEMO_PROJECTS.length).toBeLessThanOrEqual(3);
  });

  it('quotes passages that really are in their messages', () => {
    const byKey = new Map(DEMO_CONVERSATIONS.map((c) => [c.key, c]));
    for (const item of DEMO_ITEMS) {
      if (!item.source) continue;
      const turn = byKey.get(item.source.conversation)?.turns[item.source.turn];
      expect(turn, item.key).toBeDefined();
      if (item.source.passage) expect(turn, item.key).toContain(item.source.passage);
    }
  });

  it('builds valid conversations dated before now', () => {
    const conversations = buildDemoConversations(NOW);
    for (const c of conversations) {
      expect(c.id).toBe(conversationId(c.provider, c.sourceId));
      expect(isDemoConversationId(c.id)).toBe(true);
      expect(c.schemaVersion).toBe(SCHEMA_VERSION);
      expect(c.updatedAt!).toBeLessThan(NOW);
    }
  });

  it('seeds conversations, projects, memory, highlights and a replaced decision', async () => {
    const repo = freshRepo();
    const summary = await seedDemoLibrary(repo, NOW);
    expect(summary).toEqual({ conversations: DEMO_CONVERSATIONS.length, projects: DEMO_PROJECTS.length, items: DEMO_ITEMS.length });

    expect(await repo.count()).toBe(DEMO_CONVERSATIONS.length);
    const projects = await repo.listProjects();
    expect(projects.map((p) => p.name).sort()).toEqual(DEMO_PROJECTS.map((p) => p.name).sort());
    for (const p of projects) {
      expect(p.memory).toBeTruthy();
      expect(await repo.memoryRevisions(p.id)).toHaveLength(1);
      expect((await repo.conversationIdsFor(p.id)).length).toBeGreaterThan(0);
    }

    const all = await repo.listItems({ includeSuperseded: true });
    expect(all).toHaveLength(DEMO_ITEMS.length);
    expect(all.every((i) => i.tags?.includes(DEMO_TAG))).toBe(true);

    const highlights = all.filter((i) => i.origin === 'highlight');
    expect(highlights.length).toBeGreaterThan(5);
    for (const h of highlights) {
      const conversation = await repo.get(h.conversationId!);
      expect(resolveAnchor(h.anchor!, conversation!).match).toBe('id');
    }

    const replaced = all.filter((i) => i.supersededBy);
    expect(replaced).toHaveLength(1);
    const replacement = all.find((i) => i.id === replaced[0]!.supersededBy)!;
    expect(replacement.supersedes).toBe(replaced[0]!.id);
    expect(replacement.type).toBe('decision');
    // Current lists hide the replaced decision.
    expect((await repo.listItems()).some((i) => i.id === replaced[0]!.id)).toBe(false);
    expect(await hasDemoData(repo)).toBe(true);
  });

  it('replaces an earlier demo instead of duplicating it', async () => {
    const repo = freshRepo();
    await seedDemoLibrary(repo, NOW);
    await seedDemoLibrary(repo, NOW + 1000);
    expect(await repo.count()).toBe(DEMO_CONVERSATIONS.length);
    expect(await repo.listProjects()).toHaveLength(DEMO_PROJECTS.length);
    expect(await repo.listItems({ includeSuperseded: true })).toHaveLength(DEMO_ITEMS.length);
  });

  it('removes only demo data, leaving what the user added', async () => {
    const repo = freshRepo();
    await repo.save([
      {
        id: 'claude:user-1',
        provider: 'claude',
        sourceId: 'user-1',
        kind: 'conversation',
        title: 'My own chat',
        savedAt: NOW,
        capturedVia: 'export',
        messages: [{ id: 'm1', role: 'user', content: 'Hello' }],
        schemaVersion: SCHEMA_VERSION,
      },
    ]);
    const mine = await repo.createProject({ name: 'My project' });
    await repo.createItem({ type: 'note', content: 'My note', projectId: mine.id });

    await seedDemoLibrary(repo, NOW);
    const removed = await removeDemoLibrary(repo);
    expect(removed).toEqual({ conversations: DEMO_CONVERSATIONS.length, projects: DEMO_PROJECTS.length, items: DEMO_ITEMS.length });

    expect((await repo.all()).map((c) => c.id)).toEqual(['claude:user-1']);
    expect((await repo.listProjects()).map((p) => p.name)).toEqual(['My project']);
    expect((await repo.listItems()).map((i) => i.content)).toEqual(['My note']);
    expect(await hasDemoData(repo)).toBe(false);
  });
});
