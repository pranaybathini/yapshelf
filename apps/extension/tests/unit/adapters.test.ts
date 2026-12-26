// @vitest-environment happy-dom
import { captureConversation, probe } from '../../src/adapters/capture';
import { elementToMarkdown } from '../../src/adapters/html-to-markdown';
import { CaptureError, type PageContext } from '../../src/adapters/types';
import {
  chatgptPageHtml,
  chatgptPageHtmlV2,
  CLAUDE_ORG,
  CLAUDE_PAGE_ID,
  claudeOrganizations,
  claudePageConversation,
  claudePageHtml,
} from '@yapshelf/core/testing/data';

function pageContext(url: string, html: string, fetchImpl?: typeof fetch): PageContext {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return {
    url: new URL(url),
    document: doc,
    fetch: fetchImpl ?? (async () => new Response('not found', { status: 404 })),
    now: () => 42,
  };
}

function claudeFetch(routes: Record<string, unknown>): { fetch: typeof fetch; calls: string[] } {
  const calls: string[] = [];
  const impl = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push(url.pathname + url.search);
    expect(init?.credentials).toBe('include');
    const body = routes[url.pathname];
    return body === undefined ? new Response('{}', { status: 404 }) : Response.json(body);
  };
  return { fetch: impl as typeof fetch, calls };
}

const CHATGPT_URL = 'https://chatgpt.com/c/6759e1a2-3b4c-8000-9d1e-0f1a2b3c4d5e';
const CLAUDE_URL = `https://claude.ai/chat/${CLAUDE_PAGE_ID}`;

it('leaves out the small site icons ChatGPT shows beside its sources', () => {
  const el = document.createElement('div');
  el.innerHTML = '<p>The oldest lighthouse.</p><img alt="Tower" src="https://images.openai.com/static-rsc-4/a"><span role="button"><span data-d-component="favicon"><img src="https://www.google.com/s2/favicons?domain=https://example.com"></span>Celebrity Cruises</span>';
  const text = elementToMarkdown(el);
  expect(text).toContain('![Tower](https://images.openai.com/static-rsc-4/a)');
  expect(text).toContain('Celebrity Cruises');
  expect(text).not.toContain('favicons');
});

describe('ChatGPT page capture (2026 layout)', () => {
  it('reads messages without the old author-role attributes', async () => {
    const c = await captureConversation(pageContext(CHATGPT_URL, chatgptPageHtmlV2()));
    expect(c.messages.map((m) => [m.id, m.role])).toEqual([
      ['uuu-1', 'user'],
      ['aaa-2', 'assistant'],
    ]);
    expect(c.messages[0]!.content).toBe('How do I count words?\nKeep it short.');
    expect(c.messages[1]!.content).toContain('**HashMap**');
    expect(c.messages[1]!.content).not.toContain('ChatGPT said');
    expect(c.messages[1]!.content).not.toContain('Copy');
    expect(c.messages[1]!.content).toContain('```python\ncounts = {}\nprint(counts)\n```');
    expect(c.messages[1]!.content).toContain('# Plan\n\n- one\n- two');
    expect(c.messages[1]!.content).not.toContain('Open editor');
    expect(c.messages[1]!.content).toContain('![A chart](https://images.openai.com/static/a.png)');
  });
});

describe('ChatGPT page capture', () => {
  it('reads messages from stable attributes and converts the reply to Markdown', async () => {
    const c = await captureConversation(pageContext(CHATGPT_URL, chatgptPageHtml()));
    expect(c.id).toBe('chatgpt:6759e1a2-3b4c-8000-9d1e-0f1a2b3c4d5e');
    expect(c.title).toBe('Counting words in Python');
    expect(c.capturedVia).toBe('page-dom');
    expect(c.messages.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(c.messages[0]!.content).toBe('How do I count words?\nKeep it short.');
    const reply = c.messages[1]!.content;
    expect(reply).toContain('Use a **HashMap**:');
    expect(reply).toContain('```python\ncounts = {}\nfor w in words:\n    counts[w] = counts.get(w, 0) + 1\n```');
    expect(reply).toContain('-   Fast lookups');
    expect(reply).toContain('| Op | Cost |');
    expect(reply).not.toContain('Copy code');
    expect(c.messages[1]!.model).toBe('gpt-5');
  });

  it('works on project chat URLs and the old domain', async () => {
    const url = 'https://chat.openai.com/g/g-p-abc123/c/6759e1a2-3b4c-8000-9d1e-0f1a2b3c4d5e';
    const c = await captureConversation(pageContext(url, chatgptPageHtml()));
    expect(c.sourceId).toBe('6759e1a2-3b4c-8000-9d1e-0f1a2b3c4d5e');
  });

  it('refuses while a reply is being written', async () => {
    await expect(captureConversation(pageContext(CHATGPT_URL, chatgptPageHtml({ streaming: true })))).rejects.toMatchObject({
      code: 'still-writing',
    });
  });

  it('refuses to save half a chat when a message comes out empty', async () => {
    await expect(captureConversation(pageContext(CHATGPT_URL, chatgptPageHtml({ emptyAssistant: true })))).rejects.toThrow(
      /Message 2 came out empty/,
    );
  });

  it('explains a page with no conversation id or no messages', async () => {
    await expect(captureConversation(pageContext('https://chatgpt.com/', chatgptPageHtml()))).rejects.toMatchObject({
      code: 'no-conversation',
    });
    await expect(captureConversation(pageContext(CHATGPT_URL, '<html><body><p>redesigned</p></body></html>'))).rejects.toMatchObject({
      code: 'no-messages',
    });
  });

  it('probes the page without capturing', () => {
    expect(probe(pageContext(CHATGPT_URL, chatgptPageHtml()))).toEqual({
      provider: 'chatgpt',
      conversationId: '6759e1a2-3b4c-8000-9d1e-0f1a2b3c4d5e',
      title: 'Counting words in Python',
    });
    expect(probe(pageContext('https://example.com/c/abcdefgh', ''))).toBeNull();
  });
});

describe('Claude page capture', () => {
  it('prefers the page data for the open conversation, trying chat organizations first', async () => {
    const { fetch, calls } = claudeFetch({
      '/api/organizations': claudeOrganizations,
      [`/api/organizations/${CLAUDE_ORG}/chat_conversations/${CLAUDE_PAGE_ID}`]: claudePageConversation,
    });
    const c = await captureConversation(pageContext(CLAUDE_URL, claudePageHtml(), fetch));
    expect(c.capturedVia).toBe('page-data');
    expect(c.messages.map((m) => m.id)).toEqual(['p-u1', 'p-a1', 'p-u2', 'p-a2']);
    expect(calls[0]).toBe('/api/organizations');
    expect(calls[1]).toContain(`/api/organizations/${CLAUDE_ORG}/chat_conversations/${CLAUDE_PAGE_ID}?tree=True`);
    expect(calls).toHaveLength(2);
  });

  it('ignores page data for a different conversation and falls back to the page', async () => {
    const { fetch } = claudeFetch({
      '/api/organizations': claudeOrganizations,
      [`/api/organizations/${CLAUDE_ORG}/chat_conversations/${CLAUDE_PAGE_ID}`]: {
        ...claudePageConversation,
        uuid: 'ffffffff-4b5a-4968-8778-695a4b3c2d1e',
      },
    });
    const c = await captureConversation(pageContext(CLAUDE_URL, claudePageHtml(), fetch));
    expect(c.capturedVia).toBe('page-dom');
  });

  it('reads the page by stable attributes when the data request fails', async () => {
    const c = await captureConversation(pageContext(CLAUDE_URL, claudePageHtml()));
    expect(c.capturedVia).toBe('page-dom');
    expect(c.title).toBe('Postgres index tuning');
    expect(c.messages.map((m) => [m.role, m.content])).toEqual([
      ['user', 'My query is slow'],
      ['assistant', 'Add an index:\n\n```sql\nCREATE INDEX ON orders (user_id);\n```'],
      ['user', 'Thanks, it is fast now'],
      ['assistant', 'Great. Check the plan with `EXPLAIN ANALYZE`.'],
    ]);
  });

  it('survives a network error during the data request', async () => {
    const failing = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;
    const c = await captureConversation(pageContext(CLAUDE_URL, claudePageHtml(), failing));
    expect(c.capturedVia).toBe('page-dom');
  });

  it('refuses while Claude is still writing, before any request', async () => {
    const { fetch, calls } = claudeFetch({});
    await expect(captureConversation(pageContext(CLAUDE_URL, claudePageHtml({ streaming: true }), fetch))).rejects.toBeInstanceOf(
      CaptureError,
    );
    expect(calls).toHaveLength(0);
  });

  it('only treats /chat/<uuid> pages as conversations', async () => {
    await expect(captureConversation(pageContext('https://claude.ai/new', claudePageHtml()))).rejects.toMatchObject({
      code: 'no-conversation',
    });
    await expect(
      captureConversation(pageContext('https://claude.ai/chat/../api/organizations', claudePageHtml())),
    ).rejects.toMatchObject({ code: 'no-conversation' });
  });
});

describe('plain text of typed messages', async () => {
  const { plainText } = await import('../../src/adapters/dom');
  const el = (html: string) => new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html').body.firstElementChild!;

  it('keeps line breaks, separates paragraphs and drops buttons and hidden labels', () => {
    expect(plainText(el('<p>one</p><p>two<br>three</p><button>Edit</button><span class="sr-only">You said</span>'))).toBe(
      'one\n\ntwo\nthree',
    );
    expect(plainText(el('<div class="whitespace-pre-wrap">a\n  b\n\n\n\nc</div>'))).toBe('a\n  b\n\nc');
  });
});

it('keeps multiple Markdown blocks, relative links, image-only turns and query parameters',async()=>{
 const chat=await captureConversation(pageContext(CHATGPT_URL,`<div data-accepted-prompt-id="q"><img alt="Input" src="/input.png"></div>
 <div data-chatgpt-assistant-response data-message-id="answer">
 <div class="markdown"><h2>First</h2><a href="/docs/test(a)?x=2&amp;y=4">Manual</a></div>
 <img alt="Map" src="/map one.png"><div class="markdown"><strong>Second</strong><a href="javascript:alert(1)">discard</a></div>
 </div>`));
 expect(chat.messages[0]!.content).toContain('![Input](https://chatgpt.com/input.png)');
 const body=chat.messages[1]!.content;
 expect(body).toContain('## First');
 expect(body).toContain('**Second**');
 expect(body).toContain('[Manual](https://chatgpt.com/docs/test%28a%29?x=2&y=4)');
 expect(body).toContain('![Map](https://chatgpt.com/map%20one.png)');
 expect(body).not.toContain('javascript:');
});

it('links a picture uploaded to Claude, which the page only shows from a temporary address',async()=>{
 const org='11111111-2222-4333-8444-555555555555', file='66666666-7777-4888-9999-000000000000';
 const preview=`/api/${org}/files/${file}/preview`;
 const image=(file_name:string,preview_url:string)=>({file_kind:'image',file_name,preview_url});
 const {fetch}=claudeFetch({
 '/api/organizations':claudeOrganizations,
 [`/api/organizations/${CLAUDE_ORG}/chat_conversations/${CLAUDE_PAGE_ID}`]:{
 uuid:CLAUDE_PAGE_ID,chat_messages:[
 {uuid:'q',sender:'human',text:'',content:[{type:'text',text:'What is this?'}],files:[image('my [sun].png',preview),image('away.png','https://example.com/x.png'),image('odd.png','/api/../logout'),{file_kind:'document',file_name:'notes.pdf',preview_url:preview}]},
 {uuid:'a',sender:'assistant',text:'A sun.'},
 {uuid:'q2',sender:'human',text:'And this?',files:[image('two.png',preview)]},
 {uuid:'a2',sender:'assistant',text:'Two.'}]}
 });
 const chat=await captureConversation(pageContext(CLAUDE_URL,'<div data-testid="user-message">What is this?</div><div data-is-streaming="false">A sun.</div>',fetch));
 expect(chat.messages.map(m=>m.content)).toEqual([
 `![my sun.png](https://claude.ai${preview})\n\nWhat is this?\n\n*Attached: away.png, odd.png, notes.pdf*`,'A sun.',
 `![two.png](https://claude.ai${preview})\n\nAnd this?`,'Two.']);
});

it.each([
 ['the turn is marked as in progress','<div data-talvt-turn-state="in_progress">TURNS</div>'],
 ['the message box shows Stop','<div data-talvt-turn-state="complete">TURNS</div><form><button aria-label="Stop"></button></form>'],
])('refuses a ChatGPT reply that is still being written when %s',async(_name,layout)=>{
 const turns='<div data-accepted-prompt-id="q">Story?</div><div data-chatgpt-assistant-response data-message-id="a"><div class="markdown">Once upon</div></div>';
 await expect(captureConversation(pageContext(CHATGPT_URL,layout.replace('TURNS',turns)))).rejects.toThrow('still writing');
});

it('saves a finished ChatGPT reply while another Stop button, such as read aloud, is on the page',async()=>{
 const chat=await captureConversation(pageContext(CHATGPT_URL,'<div data-talvt-turn-state="complete"><div data-accepted-prompt-id="q">Story?</div><div data-chatgpt-assistant-response data-message-id="a"><div class="markdown">The end</div></div><button aria-label="Stop"></button></div>'));
 expect(chat.messages.map(m=>m.content)).toEqual(['Story?','The end']);
});

it('restores a Claude image-only reply and its outer link while retaining the provider ID',async()=>{
 const {fetch}=claudeFetch({
 '/api/organizations':claudeOrganizations,
 [`/api/organizations/${CLAUDE_ORG}/chat_conversations/${CLAUDE_PAGE_ID}`]:{
 uuid:CLAUDE_PAGE_ID,chat_messages:[{uuid:'q',sender:'human',text:'Draw'},{uuid:'a',sender:'assistant',content:[]}]}
 });
 const chat=await captureConversation(pageContext(CLAUDE_URL,'<div data-testid="user-message">Draw</div><div data-is-streaming="false"><a href="/source"><img alt="Plan" src="/plan.png"></a></div>',fetch));
 expect(chat.messages[1]?.id).toBe('a');
 expect(chat.messages[1]?.content).toContain('![Plan](https://claude.ai/plan.png)');
 expect(chat.messages[1]?.content).toContain('https://claude.ai/source');
});
