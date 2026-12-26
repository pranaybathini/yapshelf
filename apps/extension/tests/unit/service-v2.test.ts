import { Repository, YapShelfDB } from '@yapshelf/core/db';
import { claudeConversationToModel, type ClaudeConversation } from '@yapshelf/core/import/claude';
import { claudePageConversation, CLAUDE_PAGE_ID } from '@yapshelf/core/testing/data';
import { stableHash } from '@yapshelf/core/model';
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
      messageCount: conversation.messages.length,
      savedAt: expect.any(Number),
      missingPictures: 0,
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

describe('automatic saves of a chat with an uploaded picture', () => {
  const withPicture = (key: string, question = 'What is this?') => ({
    ...conversation,
    messages: conversation.messages.map((m, i) => (i ? m : { ...m, content: `![sun.png](https://local.yapshelf.invalid/${key})\n\n${question}` })),
  });
  const automatic = async (incoming: typeof conversation) => {
    const d = deps(() => ({ ok: true, conversation: incoming }));
    await d.repo.save([withPicture('saved-picture')]);
    const result = ok(await saveTab(d, 3, CLAUDE_PAGE_ID));
    return { status: result.status, reviews: await d.repo.database.recovery.count(), first: (await d.repo.get(conversation.id))!.messages[0]!.content };
  };

  it('does not take the new temporary address of the same picture for an edit', async () => {
    expect(await automatic(withPicture('another-visit'))).toEqual({
      status: 'unchanged',
      reviews: 0,
      first: '![sun.png](https://local.yapshelf.invalid/saved-picture)\n\nWhat is this?',
    });
  });

  it('adds the new messages after an edited question instead of asking or replacing', async () => {
    const edited = { ...conversation, messages: ['e-q', 'e-a'].map((id, i) => ({ ...conversation.messages[i]!, id, content: id })) };
    const d = { ...deps(() => ({ ok: true, conversation: edited })), replaceIncoming: async () => true };
    await d.repo.save([conversation]);
    expect(ok(await saveTab(d, 3, CLAUDE_PAGE_ID))).toMatchObject({ status: 'updated', review: false });
    expect((await d.repo.get(conversation.id))!.messages.map((m) => m.id)).toEqual([...conversation.messages.map((m) => m.id), 'e-q', 'e-a']);
  });

  it('adds the new messages for the Save button too, unless the person chose to replace', async () => {
    const edited = { ...conversation, messages: ['e-q', 'e-a'].map((id, i) => ({ ...conversation.messages[i]!, id, content: id })) };
    const saved = async (replace: boolean) => {
      const d = { ...deps(() => ({ ok: true, conversation: edited })), replaceIncoming: async () => replace };
      await d.repo.save([conversation]);
      const result = ok(await saveTab(d, 3));
      const ids = (await d.repo.get(conversation.id))!.messages.map((m) => m.id);
      // The count people read is what is saved, not what the page still shows.
      expect(result).toMatchObject({ status: 'updated', review: false, messageCount: ids.length });
      return ids;
    };
    expect(await saved(false)).toEqual([...conversation.messages.map((m) => m.id), 'e-q', 'e-a']);
    expect(await saved(true)).toEqual(['e-q', 'e-a']);
  });

  it('still asks for a review when the words changed too', async () => {
    expect(await automatic(withPicture('another-visit', 'And this?'))).toMatchObject({ reviews: 1 });
  });
});

describe('automatic saves on a site that gives messages no id', () => {
  const chat = (visit: number, more: string[] = [], picture = `![A cat](https://pictures.example/a?visit=${visit})`) => ({
    ...conversation,
    id: 'gemini:garden-123',
    provider: 'gemini' as const,
    sourceId: 'garden-123',
    url: 'https://gemini.google.com/app/garden-123',
    messages: ['Draw a cat', `Here it is.\n\n${picture}`, ...more].map((content, i) => {
      const role = i % 2 ? ('assistant' as const) : ('user' as const);
      return { id: `${role}-${stableHash(content)}-1`, role, content };
    }),
  });
  function site() {
    let now = chat(1);
    let data = 'iVBORw0KGgo=';
    const asked: string[][] = [];
    const d: ServiceDeps = {
      ...deps((m) => {
        if (m.type === 'tk:capture') return { ok: true, conversation: now, complete: false, warnings: ['Loaded messages only.'] };
        if (m.type !== 'tk:pictures') return undefined;
        asked.push(m.urls);
        return { images: m.urls.map((url) => ({ url, type: 'image/png', data })) };
      }),
      tabUrl: async () => 'https://gemini.google.com/app/garden-123',
    };
    const send = d.sendToTab;
    d.sendToTab = async <T,>(tab: number, m: ContentRequest) => (m.type === 'tk:probe' ? ({ provider: 'gemini', conversationId: 'garden-123', title: 'Cat' } as T) : send<T>(tab, m));
    return { d, asked, draw: (next: string) => void (data = next), visit: (next: typeof now) => ((now = next), saveTab(d, 3, 'garden-123')) };
  }

  it('saves the chat and its picture once, however often the address of the picture changes', async () => {
    const { d, asked, visit } = site();
    expect(ok(await visit(chat(1)))).toMatchObject({ status: 'added', messageCount: 2 });
    expect(ok(await visit(chat(2)))).toMatchObject({ status: 'unchanged' });
    expect(ok(await visit(chat(3, ['Its name?', 'Miso'])))).toMatchObject({ status: 'updated', messageCount: 4, review: false });
    expect(asked).toEqual([['https://pictures.example/a?visit=1']]);
    expect(await d.repo.database.images.count()).toBe(1);
  });

  it('compares a picture that only exists in the tab by its pixels, not by its description', async () => {
    const { d, asked, visit, draw } = site();
    const tab = (id: string, about: string) => `![${about}](https://local.yapshelf.invalid/${id})`;
    expect(ok(await visit(chat(1, [], tab('one', ', AI generated'))))).toMatchObject({ status: 'added' });
    // The next visit has the full description and a new address.
    expect(ok(await visit(chat(1, [], tab('two', 'A ginger cat asleep on a mat'))))).toMatchObject({ messageCount: 2, review: false });
    expect((await d.repo.get('gemini:garden-123'))!.messages[1]!.content).toContain('![A ginger cat asleep on a mat](');
    // A picture that was read in this visit is not read again.
    expect(ok(await visit(chat(1, ['Its name?', 'Miso'], tab('two', 'A ginger cat asleep on a mat'))))).toMatchObject({ messageCount: 4 });
    expect(asked).toHaveLength(2);
    draw('R0lGODlhAQABAAAAACw=');
    expect(ok(await visit(chat(1, [], tab('three', 'A ginger cat asleep on a mat'))))).toMatchObject({ messageCount: 5 });
    expect(await d.repo.database.images.count()).toBe(2);
  });

  it('does not save another chat than the one that asked', async () => {
    const { d } = site();
    expect(await saveTab(d, 3, 'other-chat')).toMatchObject({ ok: false });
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

  describe('when the chat is already saved', () => {
    const asked: string[] = [];
    const saved = async (extra: Partial<typeof conversation> = {}) => {
      asked.length = 0;
      const d = deps((m) => (asked.push(m.type), { ok: true, conversation }));
      await d.repo.save([{ ...conversation, ...extra }]);
      return d;
    };
    const highlight = async (d: ServiceDeps, target: object) =>
      await handleContentRequest(d, 3, { type: 'ys:highlight-from-page', highlightType: 'idea', target: { ...passageTarget, ...target } });

    it('attaches to that message at once, without reading the whole chat again', async () => {
      const r = ok(await highlight(await saved(), { domMessageId: 'p-a1' }));
      expect(r.item.anchor).toMatchObject({ messageId: 'p-a1', scope: 'passage', quote: 'CREATE INDEX ON orders' });
      expect(asked).not.toContain('tk:capture');
    });

    it('reads the chat again when the message changed since, is new, or the page gives no message id', async () => {
      const old = conversation.messages.map((m) => (m.id === 'p-a1' ? { ...m, content: 'Something else' } : m));
      await highlight(await saved({ messages: old }), { domMessageId: 'p-a1' });
      expect(asked).toContain('tk:capture');
      await highlight(await saved({ messages: conversation.messages.slice(0, 1) }), { domMessageId: 'p-a1' });
      expect(asked).toContain('tk:capture');
      await highlight(await saved(), {});
      expect(asked).toContain('tk:capture');
    });

    it('reads the chat again for a whole message whose saved text is different', async () => {
      const whole = { index: 2, role: 'user', domMessageId: 'p-u2', text: 'Thanks, it is fast now', quote: undefined };
      expect(ok(await highlight(await saved(), whole)).item.anchor).toMatchObject({ scope: 'message', messageId: 'p-u2' });
      expect(asked).not.toContain('tk:capture');
      const old = conversation.messages.map((m) => (m.id === 'p-u2' ? { ...m, content: 'Thanks' } : m));
      await highlight(await saved({ messages: old }), whole);
      expect(asked).toContain('tk:capture');
    });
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
