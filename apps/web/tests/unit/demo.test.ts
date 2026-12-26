import { resolveAnchor } from '@yapshelf/core/anchors';
import { buildGraph } from '@yapshelf/core/graph';
import { isNote, linksIn } from '@yapshelf/core/notes';
import { conversationId, PROVIDERS, SCHEMA_VERSION } from '@yapshelf/core/schema';
import { sketchArrows, sketchLinks } from '@yapshelf/core/sketches';
import { LibraryView } from '@yapshelf/core/snapshot';
import { buildDemoConversations, DEMO_TAG, hasDemoData, isDemoConversationId, removeDemoLibrary, seedDemoLibrary } from '../../src/app/demo';
import { DEMO_CONVERSATIONS, DEMO_ITEMS, DEMO_PROJECTS } from '../../src/app/demo-data';
import { DEMO_DIAGRAMS, DEMO_NOTES, DEMO_PROMPTS } from '../../src/app/demo-extras';
import { freshRepo } from './helpers';

const NOW = Date.UTC(2026, 11, 13, 12);
const ADDED = {
  conversations: DEMO_CONVERSATIONS.length,
  projects: DEMO_PROJECTS.length,
  items: DEMO_ITEMS.length + DEMO_NOTES.length,
  diagrams: DEMO_DIAGRAMS.length,
  prompts: DEMO_PROMPTS.length,
};

describe('demo data', () => {
  it('is a small, realistic library from every site YapShelf saves from', () => {
    expect(DEMO_CONVERSATIONS.length).toBeGreaterThanOrEqual(20);
    expect(DEMO_CONVERSATIONS.length).toBeLessThanOrEqual(35);
    const sites = PROVIDERS.filter((p) => p !== 'claude-code' && p !== 'other');
    expect(new Set(DEMO_CONVERSATIONS.map((c) => c.provider))).toEqual(new Set(sites));
    expect(new Set(DEMO_CONVERSATIONS.map((c) => c.key)).size).toBe(DEMO_CONVERSATIONS.length);
  });

  it('has something to try on every page: notes, diagrams, links, groups, tags, stars and prompts', async () => {
    const repo = freshRepo();
    await seedDemoLibrary(repo, NOW);
    const view = new LibraryView(await repo.snapshot());
    const { items, sketches = [], prompts = [], meta = [] } = view.snapshot;
    const notes = items.filter(isNote);
    // A note may stand alone. At least one does, and at least one leads to a chat and a diagram.
    expect(notes.some((n) => !n.conversationId && !n.projectId && !linksIn(n.content).length)).toBe(true);
    expect(notes.some((n) => ['conversations', 'diagrams'].every((kind) => view.connections.of({ kind: 'notes', id: n.id }).some((c) => c.to.kind === kind)))).toBe(true);
    // Every link in the demo leads somewhere.
    for (const n of notes) for (const l of linksIn(n.content)) expect(view.connections.of({ kind: 'notes', id: n.id }).map((c) => c.to)).toContainEqual(l);
    for (const s of sketches) {
      expect(sketchArrows(s.scene).length).toBeGreaterThan(1);
      expect(s.thumb).toMatch(/^data:image\//);
      for (const l of sketchLinks(s.scene)) expect(view.connections.of({ kind: 'diagrams', id: s.id }).map((c) => c.to)).toContainEqual(l);
    }
    expect(meta.some((m) => m.links?.length)).toBe(true);
    expect(meta.some((m) => m.favoritedAt)).toBe(true);
    expect(new Set(meta.flatMap((m) => m.tags ?? [])).size).toBeGreaterThan(1);
    expect(prompts.every((p) => /\{\{.+?\}\}/.test(p.body))).toBe(true);
    // Enough in common for a graph worth looking at.
    const graph = buildGraph(view.snapshot);
    expect(graph.clusters.some((c) => c.own)).toBe(true);
    expect(graph.edges.filter((e) => e.kind === 'similar').length).toBeGreaterThan(10);
    expect(graph.edges.filter((e) => e.kind === 'link').length).toBeGreaterThan(2);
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
    expect(summary).toEqual(ADDED);

    expect(await repo.count()).toBe(DEMO_CONVERSATIONS.length);
    const projects = await repo.listProjects();
    expect(projects.map((p) => p.name).sort()).toEqual(DEMO_PROJECTS.map((p) => p.name).sort());
    for (const p of projects) {
      expect(p.memory).toBeTruthy();
      expect(await repo.memoryRevisions(p.id)).toHaveLength(1);
      expect((await repo.conversationIdsFor(p.id)).length).toBeGreaterThan(0);
    }

    const all = await repo.listItems({ includeSuperseded: true });
    expect(all).toHaveLength(ADDED.items);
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
    expect(await repo.listItems({ includeSuperseded: true })).toHaveLength(ADDED.items);
    expect(await repo.listSketches()).toHaveLength(ADDED.diagrams);
    expect(await repo.listPrompts()).toHaveLength(ADDED.prompts);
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
    await repo.createSketch({ title: 'My drawing' });
    await repo.createPrompt({ title: 'My prompt', body: 'Say {{what}}' });

    await seedDemoLibrary(repo, NOW);
    const removed = await removeDemoLibrary(repo);
    expect(removed).toEqual(ADDED);
    expect((await repo.listSketches()).map((s) => s.title)).toEqual(['My drawing']);
    expect((await repo.listPrompts()).map((p) => p.title)).toEqual(['My prompt']);
    expect(await repo.allMeta()).toEqual([]);

    expect((await repo.all()).map((c) => c.id)).toEqual(['claude:user-1']);
    expect((await repo.listProjects()).map((p) => p.name)).toEqual(['My project']);
    expect((await repo.listItems()).map((i) => i.content)).toEqual(['My note']);
    expect(await hasDemoData(repo)).toBe(false);
  });
});
