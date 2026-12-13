import { Repository, YapShelfDB } from '@yapshelf/core/db';
import { claudeConversationToModel, type ClaudeConversation } from '@yapshelf/core/import/claude';
import { claudePageConversation, CLAUDE_PAGE_ID } from '@yapshelf/core/testing/data';
import type { ContentRequest, PageRequest, ResponseMap } from '../../src/core/protocol';
import { handleContentRequest, handlePageRequest, highlightFromMenu, saveTab, type ServiceDeps } from '../../src/core/service';

const conversation = claudeConversationToModel(claudePageConversation as ClaudeConversation, 5, 'page-data')!;
const probe = { provider: 'claude', conversationId: CLAUDE_PAGE_ID, title: conversation.title };

function deps(reply: (m: ContentRequest) => unknown = () => ({ ok: true, conversation })): ServiceDeps {
  return {
    repo: new Repository(new YapShelfDB(`svc2-${Math.random()}`)),
    sendToTab: async <T,>(_tabId: number, message: ContentRequest) => (message.type === 'tk:probe' ? probe : reply(message)) as T,
    tabUrl: async () => `https://claude.ai/chat/${CLAUDE_PAGE_ID}`,
    now: () => 1_000,
    randomId: () => 'r1',
  };
}

async function ask<R extends PageRequest>(d: ServiceDeps, request: R): Promise<ResponseMap[R['type']]> {
  return handlePageRequest(d, request);
}

function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error(`Expected ok, got ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
}

describe('projects through the worker', () => {
  it('creates, lists with counts, renames, archives and assigns', async () => {
    const d = deps();
    await d.repo.save([conversation]);
    const { project } = ok(await ask(d, { type: 'ys:project-create', name: 'Database work' }));
    expect(ok(await ask(d, { type: 'ys:project-assign', projectId: project.id, conversationIds: [conversation.id] })).assigned).toBe(1);
    expect(ok(await ask(d, { type: 'ys:projects-list' })).projects).toEqual([
      expect.objectContaining({ id: project.id, name: 'Database work', conversationCount: 1 }),
    ]);
    expect(ok(await ask(d, { type: 'ys:project-rename', projectId: project.id, name: 'Postgres' })).project.name).toBe('Postgres');
    ok(await ask(d, { type: 'ys:project-archive', projectId: project.id, archived: true }));
    expect(ok(await ask(d, { type: 'ys:projects-list' })).projects).toHaveLength(0);
    expect(ok(await ask(d, { type: 'ys:projects-list', includeArchived: true })).projects).toHaveLength(1);
    expect(ok(await ask(d, { type: 'ys:conversation-state', conversationId: conversation.id })).projectIds).toEqual([project.id]);
    ok(await ask(d, { type: 'ys:project-unassign', projectId: project.id, conversationIds: [conversation.id] }));
    expect(ok(await ask(d, { type: 'ys:conversation-state', conversationId: conversation.id })).projectIds).toEqual([]);
  });

  it('will not assign a conversation that is not saved, and reports missing projects', async () => {
    const d = deps();
    const { project } = ok(await ask(d, { type: 'ys:project-create', name: 'Empty' }));
    expect(await ask(d, { type: 'ys:project-assign', projectId: project.id, conversationIds: ['claude:nope'] })).toEqual({
      ok: false,
      error: 'Save the conversation before adding it to a project.',
    });
    expect(await ask(d, { type: 'ys:project-rename', projectId: 'missing-project', name: 'x' })).toEqual({
      ok: false,
      error: 'That project no longer exists.',
    });
    expect(await ask(d, { type: 'ys:project-unassign', projectId: 'missing-project', conversationIds: ['claude:x'] })).toMatchObject({ ok: false });
  });

  it('deletes a project keeping or removing its knowledge', async () => {
    const d = deps();
    await d.repo.save([conversation]);
    for (const keepKnowledge of [true, false]) {
      const { project } = ok(await ask(d, { type: 'ys:project-create', name: `P ${keepKnowledge}` }));
      const { item } = ok(
        await ask(d, { type: 'ys:highlight-create', conversationId: conversation.id, messageId: keepKnowledge ? 'p-u1' : 'p-u2', highlightType: 'question', projectId: project.id }),
      );
      ok(await ask(d, { type: 'ys:project-delete', projectId: project.id, keepKnowledge }));
      const after = await d.repo.getItem(item.id);
      if (keepKnowledge) expect(after?.projectId).toBeUndefined();
      else expect(after).toBeUndefined();
      expect(await d.repo.get(conversation.id)).toBeDefined();
    }
  });
});

describe('highlights, items and memory through the worker', () => {
  it('creates highlights, counts them, updates, supersedes and deletes items', async () => {
    const d = deps();
    await d.repo.save([conversation]);
    const first = ok(
      await ask(d, { type: 'ys:highlight-create', conversationId: conversation.id, messageId: 'p-a1', highlightType: 'decision', passage: 'Add an index' }),
    );
    expect(first.duplicate).toBe(false);
    expect(first.item).toMatchObject({ type: 'decision', origin: 'highlight', anchor: { scope: 'passage', messageId: 'p-a1', quote: 'Add an index' } });
    const again = ok(
      await ask(d, { type: 'ys:highlight-create', conversationId: conversation.id, messageId: 'p-a1', highlightType: 'decision', passage: 'Add an index' }),
    );
    expect(again).toMatchObject({ duplicate: true, item: { id: first.item.id } });
    const second = ok(
      await ask(d, { type: 'ys:highlight-create', conversationId: conversation.id, messageId: 'p-a2', highlightType: 'decision', comment: 'Use EXPLAIN' }),
    );
    expect(second.item.anchor?.scope).toBe('message');
    expect(ok(await ask(d, { type: 'ys:conversation-state', conversationId: conversation.id }))).toMatchObject({
      saved: true,
      highlightCount: 2,
      itemCount: 2,
    });

    const updated = ok(await ask(d, { type: 'ys:item-update', itemId: second.item.id, patch: { comment: '', title: 'Check the plan' } }));
    expect(updated.item.comment).toBeUndefined();
    expect(updated.item.title).toBe('Check the plan');

    ok(await ask(d, { type: 'ys:decision-supersede', oldId: first.item.id, replacementId: second.item.id }));
    expect(ok(await ask(d, { type: 'ys:items-list', conversationId: conversation.id })).items.map((i) => i.id)).toEqual([second.item.id]);
    expect(ok(await ask(d, { type: 'ys:items-list', conversationId: conversation.id, includeSuperseded: true })).items).toHaveLength(2);
    expect(await ask(d, { type: 'ys:decision-supersede', oldId: first.item.id, replacementId: second.item.id })).toMatchObject({
      ok: false,
      error: 'That decision has already been replaced.',
    });

    ok(await ask(d, { type: 'ys:item-delete', itemId: second.item.id }));
    expect((await d.repo.getItem(first.item.id))?.supersededBy).toBeUndefined();
  });

  it('refuses a highlight on a message that is not saved', async () => {
    const d = deps();
    expect(await ask(d, { type: 'ys:highlight-create', conversationId: conversation.id, messageId: 'p-a1', highlightType: 'idea' })).toEqual({
      ok: false,
      error: 'That message is no longer in the library.',
    });
  });

  it('gets and sets project memory with revisions', async () => {
    const d = deps();
    const { project } = ok(await ask(d, { type: 'ys:project-create', name: 'Memory' }));
    expect(ok(await ask(d, { type: 'ys:memory-get', projectId: project.id }))).toMatchObject({ memory: '', revisions: [] });
    ok(await ask(d, { type: 'ys:memory-set', projectId: project.id, content: '# Goals\n- Ship', note: 'first' }));
    const got = ok(await ask(d, { type: 'ys:memory-get', projectId: project.id }));
    expect(got.memory).toBe('# Goals\n- Ship');
    expect(got.revisions).toEqual([expect.objectContaining({ content: '# Goals\n- Ship', note: 'first', author: 'user' })]);
    expect(await ask(d, { type: 'ys:memory-get', projectId: 'missing-project' })).toMatchObject({ ok: false });
  });
});

describe('highlighting on the live page', () => {
  const passageTarget = { index: 1, role: 'assistant' as const, text: 'Add an index: CREATE INDEX ON orders (user_id);', quote: 'CREATE INDEX ON orders' };

  it('saves the chat first, then anchors the passage in the saved Markdown', async () => {
    const d = deps();
    const r = ok(await handleContentRequest(d, 3, { type: 'ys:highlight-from-page', highlightType: 'decision', target: passageTarget, comment: ' why ' }));
    expect(await d.repo.get(conversation.id)).toBeDefined();
    expect(r).toMatchObject({ conversationId: conversation.id, complete: true, warnings: [], duplicate: false });
    expect(r.item.anchor).toMatchObject({ messageId: 'p-a1', scope: 'passage', quote: 'CREATE INDEX ON orders' });
    expect(r.item.comment).toBe('why');
  });

  it('matches rendered text against Markdown marks', async () => {
    const d = deps();
    const target = { index: 3, role: 'assistant' as const, text: '', quote: 'Check the plan with EXPLAIN ANALYZE' };
    const r = ok(await handleContentRequest(d, 3, { type: 'ys:highlight-from-page', highlightType: 'note', target }));
    expect(r.item.anchor?.quote).toBe('Check the plan with EXPLAIN ANALYZE');
  });

  it('uses the menu path: the page names the message that was right-clicked', async () => {
    const d = deps((m) =>
      m.type === 'ys:target' ? { ok: true, target: { index: 2, role: 'user', text: 'Thanks, it is fast now' } } : { ok: true, conversation },
    );
    const r = ok(await highlightFromMenu(d, 3, 'idea', 'clicked'));
    expect(r.item.anchor).toMatchObject({ scope: 'message', messageId: 'p-u2' });
  });

  it('explains when the page cannot say what was selected, or the chat cannot be saved', async () => {
    const noSelection = deps((m) => (m.type === 'ys:target' ? { ok: false, error: 'Select text inside one message first.' } : { ok: true, conversation }));
    expect(await highlightFromMenu(noSelection, 3, 'idea', 'selection')).toEqual({ ok: false, error: 'Select text inside one message first.' });
    const garbage = deps((m) => (m.type === 'ys:target' ? { ok: true, target: { index: -4 } } : { ok: true, conversation }));
    expect(await highlightFromMenu(garbage, 3, 'idea', 'selection')).toMatchObject({ ok: false });
    const writing = deps(() => ({ ok: false, error: 'Claude is still writing a reply.' }));
    expect(await handleContentRequest(writing, 3, { type: 'ys:highlight-from-page', highlightType: 'idea', target: passageTarget })).toEqual({
      ok: false,
      error: 'Claude is still writing a reply.',
    });
    const elsewhere = deps();
    const missing = { ...passageTarget, quote: 'words that are not in this chat at all' };
    expect(await handleContentRequest(elsewhere, 3, { type: 'ys:highlight-from-page', highlightType: 'idea', target: missing })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/could not be found/),
    });
  });
});

describe('partial captures', () => {
  it('passes on the page’s warnings and marks the save incomplete', async () => {
    const d = deps(() => ({ ok: true, conversation, complete: false, warnings: ['1 message seems to be missing from the page.'] }));
    expect(await saveTab(d, 1)).toMatchObject({ ok: true, complete: false, warnings: ['1 message seems to be missing from the page.'] });
  });

  it('ignores malformed warnings rather than trusting them', async () => {
    const d = deps(() => ({ ok: true, conversation, warnings: [{ html: '<b>x</b>' }] }));
    expect(await saveTab(d, 1)).toMatchObject({ ok: true, complete: true, warnings: [] });
  });
});
