import { describe, expect, it } from 'vitest';
import type { Conversation } from '../../src/schema';
import { CONTEXT_WINDOWS, contextUse, conversationStats, libraryStats, readingMinutes, textStats } from '../../src/stats';

function convo(id: string, messages: [('user' | 'assistant'), string][], extra: Partial<Conversation> = {}): Conversation {
  return {
    id,
    provider: 'chatgpt',
    kind: 'conversation',
    title: `Chat ${id}`,
    savedAt: Date.UTC(2026, 11, 10),
    messages: messages.map(([role, content], i) => ({ id: `${id}-${i}`, role, content })),
    ...extra,
  } as Conversation;
}

describe('textStats', () => {
  it('counts characters and words exactly', () => {
    const s = textStats('Hello, brave new world.');
    expect(s.characters).toBe(23);
    expect(s.words).toBe(4);
  });

  it('counts a letter outside the BMP once and keeps contractions together', () => {
    expect(textStats('😀').characters).toBe(1);
    expect(textStats("don't stop").words).toBe(2);
  });

  it('counts each CJK character as a word and a token', () => {
    const s = textStats('你好世界');
    expect(s.words).toBe(4);
    expect(s.tokens).toBe(4);
  });

  it('returns zeros for nothing', () => {
    expect(textStats('')).toEqual({ characters: 0, words: 0, tokens: 0, codeBlocks: 0, codeLines: 0 });
  });

  it('finds fenced code, counts its lines, and includes its words', () => {
    const s = textStats('Intro text\n\n```ts\nconst a = 1;\nconst b = 2;\n```\n\nDone');
    expect(s.codeBlocks).toBe(1);
    expect(s.codeLines).toBe(2);
    expect(s.words).toBeGreaterThanOrEqual(9);
  });

  it('treats an unclosed fence as code to the end', () => {
    const s = textStats('```py\nprint(1)\nprint(2)');
    expect(s.codeBlocks).toBe(1);
    expect(s.codeLines).toBe(2);
  });

  it('estimates about four characters per token for prose', () => {
    const s = textStats('a'.repeat(400));
    expect(s.tokens).toBe(100);
  });

  it('estimates more tokens per character in code than in prose', () => {
    const prose = textStats('x'.repeat(300)).tokens;
    const code = textStats('```\n' + 'x'.repeat(300) + '\n```').tokens;
    expect(code).toBeGreaterThan(prose);
  });
});

describe('conversationStats', () => {
  it('splits what you wrote from what the assistant wrote', () => {
    const s = conversationStats(convo('a', [['user', 'one two'], ['assistant', 'three four five six'], ['user', 'seven']]));
    expect(s).toMatchObject({ messages: 3, prompts: 2, replies: 1, words: 7 });
    expect(s.yours.words).toBe(3);
    expect(s.theirs.words).toBe(4);
    expect(s.minutes).toBe(1);
  });

  it('is stable when asked twice for the same messages', () => {
    const c = convo('a', [['user', 'hello there']]);
    expect(conversationStats(c)).toEqual(conversationStats(c));
  });
});

describe('reading time and context use', () => {
  it('rounds reading time and never says zero for real text', () => {
    expect(readingMinutes(0)).toBe(0);
    expect(readingMinutes(5)).toBe(1);
    expect(readingMinutes(2200)).toBe(10);
  });

  it('grades how full a window is', () => {
    expect(contextUse(1_000, 128_000).level).toBe('ok');
    expect(contextUse(100_000, 128_000).level).toBe('high');
    expect(contextUse(130_000, 128_000)).toMatchObject({ level: 'full' });
    expect(contextUse(5, 0).fraction).toBe(0);
    expect(CONTEXT_WINDOWS).toContain(128_000);
  });
});

describe('libraryStats', () => {
  const now = Date.UTC(2026, 11, 14, 12);
  const lib = [
    convo('a', [['user', 'kafka consumer lag question'], ['assistant', 'kafka partitions explain consumer lag clearly']]),
    convo('b', [['user', 'kafka throughput'], ['assistant', 'throughput depends on partitions and batching']], { provider: 'claude', savedAt: Date.UTC(2026, 10, 3) }),
    convo('c', [['user', 'lisbon trip'], ['assistant', 'three days in alfama']], { kind: 'clip' }),
  ];

  it('totals everything and breaks it down by source', () => {
    const s = libraryStats(lib, { now });
    expect(s.conversations).toBe(3);
    expect(s.messages).toBe(6);
    expect(s.byProvider.map((p) => [p.provider, p.conversations]).sort()).toEqual([
      ['chatgpt', 1],
      ['claude', 1],
      ['clips', 1],
    ]);
  });

  it('returns twelve months ending now, with quiet months at zero', () => {
    const s = libraryStats(lib, { now });
    expect(s.byMonth).toHaveLength(12);
    expect(s.byMonth.at(-1)!.month).toBe('2026-12');
    expect(s.byMonth.at(-1)!.conversations).toBe(2);
    expect(s.byMonth.find((m) => m.month === '2026-11')!.conversations).toBe(1);
    expect(s.byMonth[0]!.conversations).toBe(0);
  });

  it('ranks terms by how many conversations use them, skipping common words and single mentions', () => {
    const terms = libraryStats(lib, { now }).topTerms.map((t) => t.term);
    expect(terms).toContain('kafka');
    expect(terms).toContain('partitions');
    expect(terms).not.toContain('lisbon');
    expect(terms).not.toContain('the');
  });

  it('lists the longest conversations first', () => {
    const s = libraryStats(lib, { now, longest: 2 });
    expect(s.longest).toHaveLength(2);
    expect(s.longest[0]!.words).toBeGreaterThanOrEqual(s.longest[1]!.words);
  });

  it('handles an empty library', () => {
    const s = libraryStats([], { now });
    expect(s).toMatchObject({ conversations: 0, words: 0, tokens: 0, minutes: 0 });
    expect(s.topTerms).toEqual([]);
  });
});
