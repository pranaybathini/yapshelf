import { shouldReplace } from '../../src/core/merge';
import { cleanTitle, safeHttpsUrl, toEpochMs, validateConversation, ValidationError, type Conversation } from '../../src/core/schema';

const make = (over: Partial<Conversation> = {}): Conversation => ({
  id: 'chatgpt:x',
  provider: 'chatgpt',
  sourceId: 'x',
  kind: 'conversation',
  title: 'T',
  savedAt: 1,
  capturedVia: 'page-dom',
  messages: [{ id: 'm', role: 'user', content: 'hi' }],
  schemaVersion: 1,
  ...over,
});

describe('schema', () => {
  it('accepts a minimal conversation', () => {
    expect(validateConversation(make()).id).toBe('chatgpt:x');
  });

  it('rejects empty messages with a readable reason', () => {
    const bad = make({ messages: [{ id: 'a', role: 'user', content: 'ok' }, { id: 'b', role: 'assistant', content: '  ' }] });
    expect(() => validateConversation(bad)).toThrow('Message 2 came out empty');
    expect(() => validateConversation(make({ messages: [] }))).toThrow('No messages were found');
  });

  it('rejects mismatched ids, unknown providers and non-https links', () => {
    expect(() => validateConversation(make({ id: 'claude:x' }))).toThrow(ValidationError);
    expect(() => validateConversation({ ...make(), provider: 'gemini' })).toThrow(ValidationError);
    expect(() => validateConversation(make({ url: 'javascript:alert(1)' }))).toThrow(ValidationError);
    expect(() => validateConversation(make({ url: 'http://chatgpt.com/c/x' }))).toThrow(ValidationError);
  });

  it('strips unknown fields', () => {
    const out = validateConversation({ ...make(), evil: '<script>' }) as Record<string, unknown>;
    expect(out.evil).toBeUndefined();
  });

  it('normalizes times and titles', () => {
    expect(toEpochMs(1733900000)).toBe(1733900000000);
    expect(toEpochMs(1733900000123)).toBe(1733900000123);
    expect(toEpochMs('2024-01-01T00:00:00Z')).toBe(Date.UTC(2024, 0, 1));
    expect(toEpochMs('nope')).toBeUndefined();
    expect(toEpochMs(-5)).toBeUndefined();
    expect(cleanTitle('  a \n b  ')).toBe('a b');
    expect(cleanTitle('')).toBe('Untitled conversation');
    expect(cleanTitle('x'.repeat(400))).toHaveLength(300);
    expect(safeHttpsUrl('http://x.com')).toBeUndefined();
  });
});

describe('merge rule', () => {
  it('a newer provider timestamp wins', () => {
    expect(shouldReplace(make({ updatedAt: 10 }), make({ updatedAt: 20 }))).toBe(true);
    expect(shouldReplace(make({ updatedAt: 20 }), make({ updatedAt: 10, messages: Array(5).fill({ id: 'm', role: 'user', content: 'x' }) }))).toBe(false);
  });

  it('without timestamps, more messages win and ties go to the incoming copy', () => {
    const two = [{ id: 'a', role: 'user' as const, content: 'a' }, { id: 'b', role: 'assistant' as const, content: 'b' }];
    expect(shouldReplace(make({ messages: two }), make())).toBe(false);
    expect(shouldReplace(make(), make({ messages: two }))).toBe(true);
    expect(shouldReplace(make(), make({ title: 'new title' }))).toBe(true);
    expect(shouldReplace(undefined, make())).toBe(true);
  });
});
