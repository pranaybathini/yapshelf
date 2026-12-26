import type { Conversation } from '../../src/schema';
import { libraryStats } from '../../src/stats';
import { periodsBetween } from '../../src/periods';
import { libraryWords, wordDetail, wordLinks, wordsOverTime } from '../../src/words';
import { conv } from './knowledge-fixture';

const DAY = 86_400_000;
const day = (n: number) => Date.UTC(2026, 0, 1) + n * DAY;
/** A chat of yours and a reply, started on a day. */
const chat = (id: string, at: number, you: string, ai: string, provider: 'chatgpt' | 'claude' = 'chatgpt'): Conversation => ({
  ...conv(id, id, provider, [you, ai]),
  createdAt: day(at),
});

const library = [
  chat('one', 0, 'Which kafka partitions?', 'Kafka partitions spread the load. Partitions keep order.'),
  chat('two', 40, 'More kafka partitions please', 'Rebalancing moves partitions.', 'claude'),
  chat('three', 90, 'Plan a trip to lisbon', 'Lisbon has trams.'),
  chat('four', 200, 'Trams in lisbon and kafka', 'Lisbon again, with kafka and ```\nsecretcode secretcode\n``` nothing else.'),
];

describe('libraryWords', () => {
  const words = libraryWords(library);
  const of = (word: string) => words.find((w) => w.word === word);

  it('counts the chats, the uses and who wrote them, with the most common first', () => {
    expect(words[0]).toMatchObject({ word: 'kafka', chats: 3, times: 5, yours: 3 });
    expect(of('partitions')).toMatchObject({ chats: 2, times: 5, yours: 2 });
    expect(of('partitions')).toMatchObject({ first: day(0), last: day(40) });
  });

  it('leaves out code, common words and words of a single chat', () => {
    expect(of('secretcode')).toBeUndefined();
    expect(of('rebalancing')).toBeUndefined();
    expect(of('with')).toBeUndefined();
  });

  it('leaves out LaTeX commands and the addresses of links', () => {
    const text = '\\begin{itemize} \\textbf{Kubernetes} [orchard](https://files.example.com/gptvetting/name.png)';
    expect(libraryWords([chat('a', 0, text, 'Fine.'), chat('b', 1, text, 'Fine.')]).map((w) => w.word).sort()).toEqual(['fine', 'kubernetes', 'orchard']);
  });

  it('has the words of the short list, in its order', () => {
    expect(words.map((w) => ({ term: w.word, conversations: w.chats }))).toEqual(libraryStats(library, { terms: 1000 }).topTerms);
  });

  it('can count only what you wrote, or only what the AI wrote', () => {
    const yours = libraryWords(library, { who: 'you' });
    expect(yours.find((w) => w.word === 'partitions')).toMatchObject({ chats: 2, times: 2 });
    expect(yours.find((w) => w.word === 'trams')).toBeUndefined();
    expect(libraryWords(library, { who: 'ai' }).find((w) => w.word === 'kafka')).toMatchObject({ chats: 2, times: 2 });
  });

  it('says who a word belongs to, against how much each of you writes', () => {
    // The replies are ten times as long as the questions, and still "budget" is your word.
    const filler = Array.from({ length: 40 }, (_, i) => `filler${String.fromCharCode(97 + (i % 26))}${i}`).join(' ');
    const rows = [1, 2, 3].map((n) => chat(`c${n}`, n, 'budget garden', `${filler} budget compost compost garden garden garden garden`));
    const found = libraryWords(rows);
    expect(found.find((w) => w.word === 'budget')?.lean).toBe('you');
    expect(found.find((w) => w.word === 'compost')?.lean).toBe('ai');
  });
});

describe('wordDetail', () => {
  it('lists the chats with the word, the most uses first, and where it is said first', () => {
    const detail = wordDetail(library, 'partitions')!;
    expect(detail.uses).toEqual([
      { id: library[0]!.id, at: day(0), times: 3, messageId: library[0]!.messages[0]!.id },
      { id: library[1]!.id, at: day(40), times: 2, messageId: library[1]!.messages[0]!.id },
    ]);
    expect(detail).toMatchObject({ chats: 2, times: 5, yours: 2 });
    expect(detail.apps).toEqual([
      { provider: 'chatgpt', chats: 1 },
      { provider: 'claude', chats: 1 },
    ]);
  });

  it('finds what a word is said together with more than by chance', () => {
    expect(wordDetail(library, 'lisbon')!.together.map((w) => w.word)).toContain('trams');
    // Garden is in every chat, so it says nothing about one of them.
    const rows = [chat('a', 1, 'garden orchard', 'citrus'), chat('b', 2, 'garden orchard', 'citrus'), chat('c', 3, 'garden pond', 'fish'), chat('d', 4, 'garden pond', 'fish')];
    expect(wordDetail(rows, 'orchard')!.together.map((w) => w.word)).toEqual(['citrus']);
    expect(wordDetail(rows, 'garden')!.together).toEqual([]);
  });

  it('knows only the side you ask for', () => {
    expect(wordDetail(library, 'kafka', { who: 'ai' })).toMatchObject({ chats: 2, times: 2 });
    expect(wordDetail(library, 'kafka', { who: 'ai' })!.uses.map((u) => u.messageId)).toEqual([library[3]!.messages[1]!.id, library[0]!.messages[1]!.id]);
  });

  it('is undefined for a word that is nowhere, also one that is part of every object', () => {
    expect(wordDetail(library, 'zeppelin')).toBeUndefined();
    expect(wordDetail(library, 'constructor')).toBeUndefined();
  });
});

describe('wordLinks', () => {
  const rows = [chat('a', 1, 'garden orchard', 'citrus'), chat('b', 2, 'garden orchard', 'citrus'), chat('c', 3, 'garden pond', 'fish'), chat('d', 4, 'garden pond', 'fish')];

  it('ties words that share chats more often than chance would have it', () => {
    const links = wordLinks(rows, ['garden', 'orchard', 'citrus', 'pond', 'fish']);
    // Garden is in every chat, so it goes with nothing in particular.
    expect(links.map((l) => [l.a, l.b].sort().join('+')).sort()).toEqual(['citrus+orchard', 'fish+pond']);
    expect(links.every((l) => l.chats === 2 && l.strength === 1)).toBe(true);
  });

  it('counts one side when asked, and knows no other words than the ones you give', () => {
    expect(wordLinks(rows, ['orchard', 'citrus'], { who: 'you' })).toEqual([]);
    expect(wordLinks(rows, ['orchard', 'pond', 'constructor'])).toEqual([]);
    expect(wordLinks([], ['orchard', 'pond'])).toEqual([]);
  });

  it('keeps the strongest ties of each word, so that a graph of them can be read', () => {
    // Twenty words that are always together, among as many chats without them.
    const words = Array.from({ length: 20 }, (_, i) => `term${String.fromCharCode(97 + i)}`);
    const many = Array.from({ length: 12 }, (_, i) => chat(`m${i}`, i, i % 2 ? words.join(' ') : `other${i}`, 'fine'));
    const links = wordLinks(many, words);
    expect(links.length).toBeGreaterThanOrEqual(19);
    expect(links.length).toBeLessThanOrEqual(60);
  });
});

describe('wordsOverTime', () => {
  it('counts the chats with each word in each period', () => {
    const periods = periodsBetween(day(0), day(200), 'month');
    const [kafka, lisbon] = wordsOverTime(library, ['kafka', 'lisbon'], periods);
    expect(kafka).toHaveLength(periods.length);
    expect(kafka!.reduce((a, b) => a + b, 0)).toBe(3);
    expect(lisbon!.filter(Boolean)).toEqual([1, 1]);
    expect(wordsOverTime(library, ['lisbon'], periods, { who: 'you' })[0]!.reduce((a, b) => a + b, 0)).toBe(2);
  });
});
