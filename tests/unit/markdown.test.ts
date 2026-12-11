import { conversationToMarkdown, markdownFileName, safeFileName, uniqueNames } from '../../src/core/markdown';
import type { Conversation } from '../../src/core/schema';

const base: Conversation = {
  id: 'claude:abc',
  provider: 'claude',
  sourceId: 'abc',
  kind: 'conversation',
  title: 'He said "hi": a test',
  url: 'https://claude.ai/chat/abc',
  createdAt: Date.UTC(2026, 0, 2, 3, 4, 5),
  savedAt: Date.UTC(2026, 0, 3),
  capturedVia: 'page-data',
  messages: [
    { id: '1', role: 'user', content: 'Question?' },
    { id: '2', role: 'assistant', content: 'Answer.\n', model: 'claude-x' },
  ],
  schemaVersion: 1,
};

describe('Markdown export', () => {
  it('writes front matter with escaped strings and one section per message', () => {
    const md = conversationToMarkdown(base);
    expect(md).toContain('title: "He said \\"hi\\": a test"');
    expect(md).toContain('provider: claude');
    expect(md).toContain('created: 2026-01-02T03:04:05.000Z');
    expect(md).toContain('## You\n\nQuestion?');
    expect(md).toContain('## Claude (claude-x)\n\nAnswer.');
    expect(md.endsWith('Answer.\n')).toBe(true);
  });

  it('makes safe, dated file names', () => {
    expect(markdownFileName(base)).toBe('2026-01-02 He said hi a test.md');
    expect(safeFileName('a/b\\c:d*e?f"g<h>i|j')).toBe('a b c d e f g h i j');
    expect(safeFileName('CON')).toBe('conversation');
    expect(safeFileName('...')).toBe('conversation');
    expect(safeFileName('x'.repeat(200))).toHaveLength(80);
  });

  it('de-duplicates file names case-insensitively', () => {
    expect(uniqueNames(['a.md', 'A.md', 'a.md', 'a (2).md'])).toEqual(['a.md', 'A (2).md', 'a (3).md', 'a (2) (2).md']);
  });
});
