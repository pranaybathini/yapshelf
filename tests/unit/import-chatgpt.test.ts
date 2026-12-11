import { parseChatGptExport, visibleBranch, fence } from '../../src/core/import/chatgpt';
import { validateConversation } from '../../src/core/schema';
import { chatgptExport, CHATGPT_ID_1, CHATGPT_ID_2 } from '../fixtures/data';

describe('ChatGPT export parser', () => {
  const { conversations, skipped } = parseChatGptExport(chatgptExport, 1_000);

  it('parses valid conversations and skips broken ones', () => {
    expect(conversations).toHaveLength(2);
    expect(skipped).toBe(1);
    for (const c of conversations) expect(() => validateConversation(c)).not.toThrow();
  });

  it('follows current_node to the visible branch and drops hidden, thinking and tool-call messages', () => {
    const c = conversations.find((x) => x.sourceId === CHATGPT_ID_1)!;
    expect(c.messages.map((m) => [m.role, m.id])).toEqual([
      ['user', 'msg-u1'],
      ['assistant', 'msg-a1'],
      ['tool', 'msg-tool-out'],
      ['assistant', 'msg-a2'],
    ]);
    expect(c.messages.some((m) => m.content.includes('older answer'))).toBe(false);
    expect(c.messages[2]!.content).toBe('```\n2\n```');
  });

  it('keeps metadata: title, url, times in ms, model', () => {
    const c = conversations.find((x) => x.sourceId === CHATGPT_ID_1)!;
    expect(c.title).toBe('Rust borrow checker help');
    expect(c.id).toBe(`chatgpt:${CHATGPT_ID_1}`);
    expect(c.url).toBe(`https://chatgpt.com/c/${CHATGPT_ID_1}`);
    expect(c.createdAt).toBe(1733900000123);
    expect(c.updatedAt).toBe(1733903600500);
    expect(c.messages[1]!.model).toBe('gpt-4o');
    expect(c.messages[0]!.model).toBeUndefined();
    expect(c.capturedVia).toBe('export');
    expect(c.savedAt).toBe(1_000);
  });

  it('without current_node takes the newest branch, and marks images', () => {
    const c = conversations.find((x) => x.sourceId === CHATGPT_ID_2)!;
    expect(c.title).toBe('Untitled conversation');
    expect(c.messages.map((m) => m.content)).toEqual(['*[image]*\n\nWhat plant is this?', 'A monstera deliciosa.']);
  });

  it('survives cycles in the message tree', () => {
    const mapping = { a: { parent: 'b', message: null }, b: { parent: 'a', message: null } };
    expect(visibleBranch(mapping, 'a')).toHaveLength(2);
  });

  it('rejects data that is not a list', () => {
    expect(() => parseChatGptExport({})).toThrow(/not a ChatGPT export/);
  });

  it('fences code that itself contains backticks', () => {
    expect(fence('a ``` b', 'md')).toBe('````md\na ``` b\n````');
  });
});
