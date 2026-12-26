import { it, expect } from 'vitest';
import { evidence, recap } from '../../src/knowledge/answers';
import { conv } from './knowledge-fixture';
import { meaningIndex } from '../../src/discovery';
import { emptySnapshot } from '../../src/snapshot';

it('anchors extracts, omits tools, and deduplicates identical evidence', () => {
  const chat = conv('a', 'Trip', 'chatgpt', ['Trip budget?', 'Trip budget is 42', 'Trip budget?', 'Trip budget is 43']);
  chat.messages.push({ role: 'tool', id: 'x', content: 'Trip budget secret' });
  const search = meaningIndex({ ...emptySnapshot(), conversations: [chat] });
  const hits = search('travel expense').hits;
  expect(recap(chat).map((r) => r.text)).toEqual(['Trip budget?', 'Trip budget is 43']);
  const rows = evidence(hits, new Map([[chat.id, chat]]), []);
  expect(rows).toHaveLength(3);
  expect(rows.every((row) => row.hit.messageId !== 'x')).toBe(true);
  expect(evidence(hits, new Map(), [])).toEqual([]);
});

import { summaryPrompt } from '../../src/knowledge/answers';
import { suggestTags } from '../../src/organize';
it('limits the model scope and excludes system and tool content', () => {
  const c = conv('a', 'Research', 'chatgpt', Array(14).fill('Turn'));
  c.messages.push({ id: 'tool', role: 'tool', content: 'hidden' });
  const data = JSON.parse(summaryPrompt(Array(8).fill(c)).user);
  expect(data).toHaveLength(5);
  expect(data[0].turns).toHaveLength(8);
  expect(JSON.stringify(data)).not.toContain('hidden');
  expect(() => summaryPrompt([])).toThrow();
});
it('suggests shared tags and ignores existing tags and fenced code', () => {
  const a = conv('a', 'Orchard planning', 'chatgpt', ['Citrus trees\n```\nprivate\n```']);
  const b = conv('b', 'Orchard design', 'chatgpt', ['Citrus fruit']);
  expect(suggestTags([a, b], ['CITRUS'])).toEqual(['orchard']);
  expect(suggestTags([a])).not.toContain('private');
});
