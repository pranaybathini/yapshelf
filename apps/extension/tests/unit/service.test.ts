import { Repository, YapShelfDB } from '@yapshelf/core/db';
import { parseClaudeExport } from '@yapshelf/core/import/claude';
import type { ContentRequest } from '../../src/core/protocol';
import { handlePageRequest, probeTab, saveSelection, saveTab, type ServiceDeps } from '../../src/core/service';
import { claudeExport } from '@yapshelf/core/testing/data';

const conversation = parseClaudeExport(claudeExport, 1).conversations[0]!;

const claudeProbe = { provider: 'claude', conversationId: conversation.sourceId, title: conversation.title };

function deps(
  overrides: Partial<ServiceDeps> & { reply?: (m: ContentRequest) => unknown; probe?: unknown } = {},
): ServiceDeps {
  const { reply, probe = claudeProbe, ...rest } = overrides;
  return {
    repo: new Repository(new YapShelfDB(`svc-${Math.random()}`)),
    sendToTab: async <T,>(_tabId: number, message: ContentRequest) => {
      if (!reply) throw new Error('Could not establish connection. Receiving end does not exist.');
      if (message.type === 'tk:probe') return probe as T;
      return reply(message) as T;
    },
    tabUrl: async () => `https://claude.ai/chat/${conversation.sourceId}`,
    now: () => 1_000,
    randomId: () => 'r1',
    ...rest,
  };
}

describe('saving the open tab', () => {
  it('validates and saves what the page sends', async () => {
    const d = deps({ reply: () => ({ ok: true, conversation }) });
    expect(await saveTab(d, 1)).toMatchObject({ ok: true, status: 'added', messageCount: 2 });
    expect(await saveTab(d, 1)).toMatchObject({ ok: true, status: 'unchanged' });
    expect(await d.repo.count()).toBe(1);
  });

  it('works when the browser does not share the tab URL', async () => {
    const d = deps({ reply: () => ({ ok: true, conversation }), tabUrl: async () => undefined });
    expect(await probeTab(d, 1)).toEqual({ ok: true, ...claudeProbe });
    expect(await saveTab(d, 1)).toMatchObject({ ok: true, status: 'added' });
  });

  it('asks for a reload when the content script is not there', async () => {
    expect(await saveTab(deps(), 1)).toMatchObject({ ok: false, error: expect.stringMatching(/Reload the page/) });
    expect(await probeTab(deps(), 1)).toEqual({ ok: false, reason: 'reload' });
  });

  it('refuses unsupported tabs without messaging them', async () => {
    const send = vi.fn();
    const d = deps({ tabUrl: async () => 'https://example.com/', sendToTab: send });
    expect(await saveTab(d, 1)).toMatchObject({ ok: false });
    expect(await probeTab(d, 1)).toEqual({ ok: false, reason: 'unsupported' });
    expect(await probeTab(deps({ tabUrl: async () => undefined }), 1)).toEqual({ ok: false, reason: 'unsupported' });
    expect(send).not.toHaveBeenCalled();
  });

  it('passes on capture errors and rejects bad or mismatched data', async () => {
    expect(await saveTab(deps({ reply: () => ({ ok: false, error: 'Claude is still writing' }) }), 1)).toEqual({
      ok: false,
      error: 'Claude is still writing',
    });
    expect(await saveTab(deps({ reply: () => ({ ok: true, conversation: { ...conversation, messages: [] } }) }), 1)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/No messages/),
    });
    const wrongSite = deps({ reply: () => ({ ok: true, conversation }), tabUrl: async () => 'https://chatgpt.com/c/abcdefgh' });
    expect(await saveTab(wrongSite, 1)).toMatchObject({ ok: false });
    const chatgptPage = deps({
      reply: () => ({ ok: true, conversation }),
      tabUrl: async () => 'https://chatgpt.com/c/abcdefgh',
      probe: { provider: 'chatgpt', conversationId: 'abcdefgh', title: 'x' },
    });
    expect(await saveTab(chatgptPage, 1)).toMatchObject({ ok: false, error: expect.stringMatching(/does not match/) });
    const strange = deps({ reply: () => ({ ok: true, conversation }), tabUrl: async () => undefined, probe: { provider: 'gemini' } });
    expect(await saveTab(strange, 1)).toMatchObject({ ok: false });
  });
});

describe('saving a selection as a clip', () => {
  it('uses the Markdown from the page when there is some', async () => {
    const d = deps({ reply: () => ({ ok: true, markdown: '## Key idea\n\nUse **indexes**.', title: 'Postgres tips' }) });
    const r = await saveSelection(d, 1, 'Key idea Use indexes.');
    expect(r).toMatchObject({ ok: true, id: 'claude:clip-r1', title: 'Key idea' });
    const clip = (await d.repo.get('claude:clip-r1'))!;
    expect(clip.kind).toBe('clip');
    expect(clip.messages[0]!.role).toBe('excerpt');
    expect(clip.messages[0]!.content).toBe('## Key idea\n\nUse **indexes**.\n\n*From: Postgres tips*');
  });

  it('falls back to the plain selection text', async () => {
    const d = deps();
    expect(await saveSelection(d, 1, '  plain words  ')).toMatchObject({ ok: true, title: 'plain words' });
    expect(await saveSelection(d, 1, '   ')).toMatchObject({ ok: false, error: 'Select some text first.' });
  });
});

describe('when the page cannot be read', () => {
  it('saves the selected text as a clip from the popup, without reading the chat', async () => {
    const d = deps({
      reply: (m) => (m.type === 'tk:selection' ? { ok: true, markdown: 'The part I wanted', title: 'T', url: `https://claude.ai/chat/${conversation.sourceId}` } : { ok: false, error: 'No messages were found on this page.' }),
    });
    expect(await handlePageRequest(d, { type: 'ys:clip-tab', tabId: 1 })).toMatchObject({ ok: true, messageCount: 1 });
    expect(await d.repo.count()).toBe(1);
  });

  it('hands back a layout report from the page, and says so when the page cannot give one', async () => {
    const ok = deps({ reply: (m) => (m.type === 'ys:layout' ? { ok: true, report: 'main\n  div' } : null) });
    expect(await handlePageRequest(ok, { type: 'ys:layout-report', tabId: 1 })).toEqual({ ok: true, report: 'main\n  div' });
    expect(await handlePageRequest(deps(), { type: 'ys:layout-report', tabId: 1 })).toMatchObject({ ok: false, error: expect.stringMatching(/Reload the page/) });
  });
});

it.each([true,false])('respects the automatic project filing preference (%s)', async enabled=>{
 const d=deps({autoFile:async()=>enabled,reply:()=>({ok:true,conversation:{...conversation,title:'Alpine trail planning'}})});
 const project=await d.repo.createProject({name:'Alpine trail'});
 expect(await saveTab(d,1)).toMatchObject({ok:true,status:'added'});
 expect(await d.repo.projectIdsFor(conversation.id)).toEqual(enabled?[project.id]:[]);
});
