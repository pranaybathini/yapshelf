/**
 * Recorded shapes of ChatGPT and Claude data, trimmed to what the parsers read.
 * Field names and nesting follow real exports and page responses; the content is made up.
 */

export const CHATGPT_ID_1 = '6759e1a2-3b4c-8000-9d1e-0f1a2b3c4d5e';
export const CHATGPT_ID_2 = '6759e1a2-3b4c-8000-9d1e-aaaaaaaaaaaa';

export const chatgptExport = [
  {
    title: 'Rust borrow checker help',
    create_time: 1733900000.123,
    update_time: 1733903600.5,
    conversation_id: CHATGPT_ID_1,
    id: CHATGPT_ID_1,
    current_node: 'node-a2',
    mapping: {
      root: { id: 'root', message: null, parent: null, children: ['sys'] },
      sys: {
        id: 'sys',
        parent: 'root',
        children: ['node-u1'],
        message: {
          id: 'sys',
          author: { role: 'system' },
          content: { content_type: 'text', parts: [''] },
          metadata: { is_visually_hidden_from_conversation: true },
        },
      },
      'node-u1': {
        id: 'node-u1',
        parent: 'sys',
        children: ['node-a1-old', 'node-a1'],
        message: {
          id: 'msg-u1',
          author: { role: 'user' },
          create_time: 1733900001,
          content: { content_type: 'text', parts: ['Why does this fail?\n\nfn main() { let s = String::new(); }'] },
          metadata: {},
        },
      },
      'node-a1-old': {
        id: 'node-a1-old',
        parent: 'node-u1',
        children: [],
        message: {
          id: 'msg-a1-old',
          author: { role: 'assistant' },
          content: { content_type: 'text', parts: ['An older answer that was regenerated.'] },
          metadata: { model_slug: 'gpt-4o' },
        },
      },
      'node-a1': {
        id: 'node-a1',
        parent: 'node-u1',
        children: ['node-think'],
        message: {
          id: 'msg-a1',
          author: { role: 'assistant' },
          create_time: 1733900010,
          content: { content_type: 'text', parts: ['It moves `s` here:\n\n```rust\nlet t = s;\n```'] },
          metadata: { model_slug: 'gpt-4o' },
          recipient: 'all',
        },
      },
      'node-think': {
        id: 'node-think',
        parent: 'node-a1',
        children: ['node-tool-call'],
        message: {
          id: 'msg-think',
          author: { role: 'assistant' },
          content: { content_type: 'thoughts', thoughts: [] },
          metadata: {},
        },
      },
      'node-tool-call': {
        id: 'node-tool-call',
        parent: 'node-think',
        children: ['node-tool-out'],
        message: {
          id: 'msg-tool-call',
          author: { role: 'assistant' },
          content: { content_type: 'code', text: 'print(1 + 1)', language: 'python' },
          metadata: {},
          recipient: 'python',
        },
      },
      'node-tool-out': {
        id: 'node-tool-out',
        parent: 'node-tool-call',
        children: ['node-a2'],
        message: {
          id: 'msg-tool-out',
          author: { role: 'tool', name: 'python' },
          content: { content_type: 'execution_output', text: '2' },
          metadata: {},
        },
      },
      'node-a2': {
        id: 'node-a2',
        parent: 'node-tool-out',
        children: [],
        message: {
          id: 'msg-a2',
          author: { role: 'assistant' },
          create_time: 1733900020,
          content: { content_type: 'text', parts: ['So the answer is 2, and ownership moved.'] },
          metadata: { model_slug: 'gpt-4o' },
          recipient: 'all',
        },
      },
    },
  },
  {
    title: null,
    create_time: 1733800000,
    update_time: 1733800100,
    id: CHATGPT_ID_2,
    current_node: null,
    mapping: {
      r: { id: 'r', message: null, parent: null, children: ['u'] },
      u: {
        id: 'u',
        parent: 'r',
        children: ['a-old', 'a-new'],
        message: {
          id: 'u',
          author: { role: 'user' },
          content: {
            content_type: 'multimodal_text',
            parts: [{ content_type: 'image_asset_pointer', asset_pointer: 'file-service://x' }, 'What plant is this?'],
          },
        },
      },
      'a-old': {
        id: 'a-old',
        parent: 'u',
        children: [],
        message: { id: 'a-old', author: { role: 'assistant' }, content: { content_type: 'text', parts: ['Old'] } },
      },
      'a-new': {
        id: 'a-new',
        parent: 'u',
        children: [],
        message: {
          id: 'a-new',
          author: { role: 'assistant' },
          content: { content_type: 'text', parts: ['A monstera deliciosa.'] },
        },
      },
    },
  },
  // Broken entry: no mapping. Must be skipped, not crash the import.
  { title: 'Broken', id: 'broken-1' },
];

export const CLAUDE_ID_1 = '1f0e2d3c-4b5a-4968-8778-695a4b3c2d1e';
export const CLAUDE_ID_2 = '2a2a2a2a-4b5a-4968-8778-695a4b3c2d1e';

export const claudeExport = [
  {
    uuid: CLAUDE_ID_1,
    name: 'Trip plan for Lisbon',
    created_at: '2024-11-20T10:00:00.000000Z',
    updated_at: '2024-11-20T10:05:00.000000Z',
    account: { uuid: 'acct' },
    chat_messages: [
      {
        uuid: 'c1-m1',
        text: 'Plan three days in Lisbon',
        content: [{ type: 'text', text: 'Plan three days in Lisbon' }],
        sender: 'human',
        created_at: '2024-11-20T10:00:00.000000Z',
        attachments: [{ file_name: 'flights.pdf', extracted_content: 'TAP 123' }],
        files: [],
      },
      {
        uuid: 'c1-m2',
        text: '',
        content: [
          { type: 'thinking', thinking: 'internal' },
          { type: 'text', text: 'Day 1: Alfama and the castle.' },
          {
            type: 'tool_use',
            name: 'artifacts',
            input: { title: 'Itinerary', content: '| Day | Plan |\n| 1 | Alfama |', language: 'markdown' },
          },
        ],
        sender: 'assistant',
        created_at: '2024-11-20T10:01:00.000000Z',
      },
    ],
  },
  {
    uuid: CLAUDE_ID_2,
    name: '',
    created_at: '2024-11-19T08:00:00Z',
    updated_at: '2024-11-19T08:00:00Z',
    chat_messages: [
      { uuid: 'c2-m1', text: 'Hello', content: [], sender: 'human', created_at: '2024-11-19T08:00:00Z' },
      { uuid: 'c2-m2', text: 'Hi! How can I help?', content: [], sender: 'assistant', created_at: '2024-11-19T08:00:01Z' },
    ],
  },
  { uuid: 'empty-one', name: 'Empty', chat_messages: [] },
];

export const CLAUDE_PAGE_ID = '3c3c3c3c-4b5a-4968-8778-695a4b3c2d1e';
export const CLAUDE_ORG = '9e9e9e9e-1111-4222-8333-944444444444';

/** The JSON claude.ai loads for one conversation, with a retried reply (tree=True). */
export const claudePageConversation = {
  uuid: CLAUDE_PAGE_ID,
  name: 'Postgres index tuning',
  created_at: '2026-12-01T09:00:00Z',
  updated_at: '2026-12-01T09:10:00Z',
  model: 'claude-sonnet-4-5',
  current_leaf_message_uuid: 'p-a2',
  chat_messages: [
    { uuid: 'p-u1', parent_message_uuid: '00000000-0000-4000-8000-000000000000', index: 0, sender: 'human', text: 'My query is slow', content: [{ type: 'text', text: 'My query is slow' }], created_at: '2026-12-01T09:00:00Z' },
    { uuid: 'p-a1-old', parent_message_uuid: 'p-u1', index: 1, sender: 'assistant', text: 'Discarded retry', content: [{ type: 'text', text: 'Discarded retry' }], created_at: '2026-12-01T09:01:00Z' },
    { uuid: 'p-a1', parent_message_uuid: 'p-u1', index: 1, sender: 'assistant', text: '', content: [{ type: 'text', text: 'Add an index:\n\n```sql\nCREATE INDEX ON orders (user_id);\n```' }], created_at: '2026-12-01T09:02:00Z' },
    { uuid: 'p-u2', parent_message_uuid: 'p-a1', index: 2, sender: 'human', text: 'Thanks, it is fast now', content: [{ type: 'text', text: 'Thanks, it is fast now' }], created_at: '2026-12-01T09:09:00Z' },
    { uuid: 'p-a2', parent_message_uuid: 'p-u2', index: 3, sender: 'assistant', text: '', content: [{ type: 'text', text: 'Great. Check the plan with EXPLAIN ANALYZE.' }], created_at: '2026-12-01T09:10:00Z' },
  ],
};

export const claudeOrganizations = [
  { uuid: '8d8d8d8d-1111-4222-8333-944444444444', name: 'API org', capabilities: ['api'] },
  { uuid: CLAUDE_ORG, name: 'Personal', capabilities: ['chat', 'claude_pro'] },
];

/** A ChatGPT conversation page, reduced to the parts around the messages. */
export function chatgptPageHtml(options: { streaming?: boolean; emptyAssistant?: boolean } = {}): string {
  const assistantBody = options.emptyAssistant
    ? '<div class="markdown prose"></div>'
    : `<div class="markdown prose w-full break-words">
         <p>Use a <strong>HashMap</strong>:</p>
         <pre><div class="code-header"><span>python</span><button>Copy code</button></div><div><code class="hljs language-python">counts = {}
for w in words:
    counts[w] = counts.get(w, 0) + 1</code></div></pre>
         <ul><li>Fast lookups</li><li>Simple</li></ul>
         <table><thead><tr><th>Op</th><th>Cost</th></tr></thead><tbody><tr><td>get</td><td>O(1)</td></tr></tbody></table>
       </div>`;
  return `<!doctype html><html><head><title>Counting words in Python</title></head><body>
  <main>
    <article data-testid="conversation-turn-1">
      <h5 class="sr-only">You said:</h5>
      <div data-message-author-role="user" data-message-id="aaa-1" class="min-h-8">
        <div class="whitespace-pre-wrap">How do I count words?
Keep it short.</div>
      </div>
    </article>
    <article data-testid="conversation-turn-2">
      <h6 class="sr-only">ChatGPT said:</h6>
      <div data-message-author-role="assistant" data-message-id="bbb-2" data-message-model-slug="gpt-5">
        ${assistantBody}
      </div>
      <div><button aria-label="Copy">Copy</button><button aria-label="Good response">Like</button></div>
    </article>
  </main>
  ${options.streaming ? '<button data-testid="stop-button" aria-label="Stop streaming"></button>' : '<button data-testid="send-button"></button>'}
</body></html>`;
}

/** A ChatGPT page in its 2026 layout, which has no `data-message-author-role` or turn test ids. */
export function chatgptPageHtmlV2(): string {
  return `<!doctype html><html><head><title>Counting words in Python</title></head><body>
  <main><div role="region" aria-label="Conversation">
    <div class="group/user-message flex flex-col items-end" data-chatgpt-search-message-ids="uuu-1" data-accepted-prompt-id="uuu-1">
      <h4 class="sr-only" data-conversation-role="user">You said:</h4>
      <div class="group/user-message flex w-full flex-col gap-1">
        <div data-user-message-bubble="true" data-user-message-has-prompt="true"><div class="whitespace-pre-wrap">How do I count words?
Keep it short.</div></div>
        <div data-markdown-copy="exclude"><button aria-label="Copy">Copy</button></div>
      </div>
    </div>
    <div class="turn">
      <div data-final-response data-chatgpt-assistant-response data-chatgpt-search-message-ids="aaa-2 aaa-3">
        <h4 class="sr-only" data-conversation-role="assistant">ChatGPT said:</h4>
        <div data-response-body="aaa-2"><div data-response-annotation-conversation data-chatgpt-selection-message-id="aaa-2">
          <p>Use a <strong>HashMap</strong>:</p><ul><li>Fast lookups</li><li>Simple</li></ul>
          <pre><div><div>python</div><div><span>counts = {}</span><span>\nprint(counts)</span></div></div></pre>
          <div data-markdown-copy="rich-block" data-markdown-copy-text="# Plan\n\n- one\n- two" data-testid="chatgpt-writing-block"><header><button aria-label="Open editor">Open</button></header><div data-markdown-copy-content="true"><h1>Plan</h1></div></div>
          <button type="button"><img src="https://images.openai.com/static/a.png" alt="A chart"></button>
        </div></div>
      </div>
      <div data-markdown-copy="exclude"><button aria-label="Copy">Copy</button></div>
    </div>
  </div></main>
  <button data-testid="send-button"></button>
</body></html>`;
}

/** A Claude conversation page, reduced to the parts around the messages. */
export function claudePageHtml(options: { streaming?: boolean } = {}): string {
  return `<!doctype html><html><head><title>Postgres index tuning - Claude</title></head><body>
  <div class="flex-1">
    <div data-test-render-count="1"><div class="group"><div data-testid="user-message"><p class="whitespace-pre-wrap break-words">My query is slow</p></div></div></div>
    <div data-test-render-count="1"><div data-is-streaming="false" class="group relative">
      <div class="font-claude-response"><p>Add an index:</p><pre><code class="language-sql">CREATE INDEX ON orders (user_id);</code></pre></div>
      <div><button aria-label="Copy">Copy</button><button>Retry</button></div>
    </div></div>
    <div data-test-render-count="1"><div data-testid="user-message"><p>Thanks, it is fast now</p></div></div>
    <div data-test-render-count="1"><div data-is-streaming="${options.streaming ? 'true' : 'false'}"><div class="font-claude-response"><p>Great. Check the plan with <code>EXPLAIN ANALYZE</code>.</p></div></div></div>
  </div>
</body></html>`;
}
