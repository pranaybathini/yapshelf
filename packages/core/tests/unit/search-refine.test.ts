import { narrowHits, type Scope } from '../../src/search-refine';
import type { LibraryHit } from '../../src/search';
import { parseChatGptExport } from '../../src/import/chatgpt';
import { chatgptExport } from '../fixtures/data';
it('narrows search by role, content and title independently of result order', () => {
  const chat = parseChatGptExport(chatgptExport, 1).conversations[0]!;
  chat.messages = [
    { id: 'a', role: 'user', content: '![photo](https://example.com/photo)' },
    { id: 'b', role: 'assistant', content: 'Use `map`' },
  ];
  const base = { conversationId: chat.id, score: 1, title: 'Test', terms: ['test'] };
  const hits: LibraryHit[] = [
    { ...base, kind: 'conversation', id: chat.id },
    ...chat.messages.map((m) => ({ ...base, kind: 'message' as const, id: m.id, messageId: m.id })),
  ];
  const find = (scope: Scope) => narrowHits(hits, scope, new Map([[chat.id, chat]]), []).map((h) => h.id);
  expect(find('My messages')).toEqual(['a']);
  expect(find('Images')).toEqual(['a']);
  expect(find('Code')).toEqual(['b']);
  expect(find('Answers')).toEqual(['b']);
  expect(find('Titles')).toEqual([chat.id]);
});
