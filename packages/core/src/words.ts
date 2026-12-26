import { ConversationCache } from './memo';
import { periodAt, type Period } from './periods';
import type { Conversation, Provider } from './schema';
import { CJK, splitCode, withoutMarkup, WORD } from './text';

/**
 * Which words a library keeps coming back to: in how many chats, how often, and who said them. Code,
 * common words and words under four letters are left out. Pure counting: nothing is stored or sent.
 */

const STOP = new Set(
  (
    'the a an and or of to in on for with is are was were be been being it its this that these those as at by from but not no yes ' +
    'can could would should will just have has had do does did done i you he she we they me my your our their them us what which who ' +
    'how why when where there here then than so if into about also more most some any all one two use used using like get got make ' +
    'made need want please thanks thank hello sure okay let lets here`s dont don t s re ll ve d m very much many other such only ' +
    'each both over under again out up down off own same too still well way new now see look check'
  ).split(/\s+/),
);


/** The distinct words of one chat, with how often each was said and how much of that was you. */
interface ChatWords {
  words: string[];
  times: Uint32Array;
  yours: Uint32Array;
}

const cache = new ConversationCache<ChatWords>();

function* wordsOf(text: string): Generator<string> {
  const prose = withoutMarkup(splitCode(text).prose).replace(CJK, ' ');
  for (const w of prose.toLowerCase().match(WORD) ?? []) if (w.length >= 4 && !STOP.has(w) && !/^\d/.test(w)) yield w;
}

function countWords(c: Pick<Conversation, 'messages'>): ChatWords {
  const at = new Map<string, number>();
  const times: number[] = [];
  const yours: number[] = [];
  for (const m of c.messages) {
    for (const w of wordsOf(m.content)) {
      let i = at.get(w);
      if (i === undefined) {
        i = times.length;
        at.set(w, i);
        times.push(0);
        yours.push(0);
      }
      times[i]!++;
      if (m.role === 'user') yours[i]!++;
    }
  }
  return { words: [...at.keys()], times: Uint32Array.from(times), yours: Uint32Array.from(yours) };
}

/** The words of a chat, counted once until that chat changes. */
export function wordsIn(c: Conversation): ChatWords {
  return cache.get(c, () => countWords(c));
}

/** Forgets the words of deleted chats. */
export function keepWordsOf(ids: ReadonlySet<string>): void {
  cache.retain(ids);
}

export type Who = 'you' | 'ai';

export interface WordOptions {
  /** Count only what you wrote, or only what the AI wrote. */
  who?: Who;
}

export interface LibraryWord {
  word: string;
  chats: number;
  /** How often it was said, and how much of that was you. */
  times: number;
  yours: number;
  /** When the first and the last chat with it started. */
  first: number;
  last: number;
  /** Whose word it is: said at least twice as readily by one of you, against all each of you wrote. */
  lean?: Who;
}

const startOf = (c: Conversation) => c.createdAt ?? c.savedAt;

/** How often a side said the word at `i`. */
const said = ({ times, yours }: ChatWords, i: number, who?: Who) => (who === 'you' ? yours[i]! : who === 'ai' ? times[i]! - yours[i]! : times[i]!);

/** Every word of at least two chats, the most common first. */
export function libraryWords(conversations: readonly Conversation[], { who }: WordOptions = {}): LibraryWord[] {
  const found = new Map<string, LibraryWord>();
  let mine = 0;
  let all = 0;
  for (const c of conversations) {
    const chat = wordsIn(c);
    const at = startOf(c);
    for (let i = 0; i < chat.words.length; i++) {
      mine += chat.yours[i]!;
      all += chat.times[i]!;
      const times = said(chat, i, who);
      if (!times) continue;
      const word = chat.words[i]!;
      const entry = found.get(word);
      if (!entry) found.set(word, { word, chats: 1, times, yours: who === 'ai' ? 0 : chat.yours[i]!, first: at, last: at });
      else {
        entry.chats++;
        entry.times += times;
        if (who !== 'ai') entry.yours += chat.yours[i]!;
        if (at < entry.first) entry.first = at;
        if (at > entry.last) entry.last = at;
      }
    }
  }
  const words = [...found.values()].filter((w) => w.chats >= 2);
  if (!who && mine && all > mine) {
    for (const w of words) {
      const you = w.yours / mine;
      const ai = (w.times - w.yours) / (all - mine);
      if (you >= ai * 2) w.lean = 'you';
      else if (ai >= you * 2) w.lean = 'ai';
    }
  }
  return words.sort((a, b) => b.chats - a.chats || a.word.localeCompare(b.word));
}

export interface WordDetail extends Omit<LibraryWord, 'lean'> {
  /** The chats with the word, the most uses first, with the message that says it first. */
  uses: { id: string; at: number; times: number; messageId: string }[];
  apps: { provider: Provider; chats: number }[];
  /** Words in the same chats more often than chance would have it. */
  together: { word: string; chats: number }[];
}

const TOGETHER = 10;

/** Everything about one word, or undefined when no chat has it. */
export function wordDetail(conversations: readonly Conversation[], word: string, { who }: WordOptions = {}): WordDetail | undefined {
  const uses: WordDetail['uses'] = [];
  const apps = new Map<Provider, number>();
  const everywhere = new Map<string, number>();
  const beside = new Map<string, number>();
  let yours = 0;
  for (const c of conversations) {
    const chat = wordsIn(c);
    const i = chat.words.indexOf(word);
    const times = i < 0 ? 0 : said(chat, i, who);
    for (const w of chat.words) {
      everywhere.set(w, (everywhere.get(w) ?? 0) + 1);
      if (times) beside.set(w, (beside.get(w) ?? 0) + 1);
    }
    if (!times) continue;
    if (who !== 'ai') yours += chat.yours[i]!;
    apps.set(c.provider, (apps.get(c.provider) ?? 0) + 1);
    uses.push({ id: c.id, at: startOf(c), times, messageId: sayer(c, word, who) });
  }
  if (!uses.length) return undefined;
  const together = [...beside]
    .flatMap(([w, chats]) => {
      const lift = chats / uses.length / (everywhere.get(w)! / conversations.length);
      return w !== word && chats >= 2 && lift >= 1.5 ? [{ word: w, chats, score: chats * Math.log(lift) }] : [];
    })
    .sort((a, b) => b.score - a.score || a.word.localeCompare(b.word))
    .slice(0, TOGETHER)
    .map(({ word: w, chats }) => ({ word: w, chats }));
  const dates = uses.map((u) => u.at);
  return {
    word,
    chats: uses.length,
    times: uses.reduce((sum, u) => sum + u.times, 0),
    yours,
    first: dates.reduce((a, b) => Math.min(a, b)),
    last: dates.reduce((a, b) => Math.max(a, b)),
    uses: uses.sort((a, b) => b.times - a.times || b.at - a.at),
    apps: [...apps].map(([provider, chats]) => ({ provider, chats })).sort((a, b) => b.chats - a.chats),
    together,
  };
}

/** Two words in the same chats more often than chance would have it. */
export interface WordLink {
  a: string;
  b: string;
  /** The chats with both. */
  chats: number;
  /** Against the strongest tie here, 0 to 1. */
  strength: number;
}

/** Every word keeps this many of its strongest ties. More would be a ball of wool. */
const TIES = 3;

/** The positions, in a list of words, of the ones that a chat has. */
function* chatsWith(conversations: readonly Conversation[], words: readonly string[], who?: Who): Generator<[Conversation, number[]]> {
  const at = new Map(words.map((w, i) => [w, i]));
  for (const c of conversations) {
    const chat = wordsIn(c);
    const here: number[] = [];
    chat.words.forEach((w, i) => {
      const word = at.get(w);
      if (word !== undefined && said(chat, i, who)) here.push(word);
    });
    yield [c, here];
  }
}

/** Which of these words go together, the strongest ties first. */
export function wordLinks(conversations: readonly Conversation[], words: readonly string[], { who }: WordOptions = {}): WordLink[] {
  const n = words.length;
  const chats = new Uint32Array(n);
  const both = new Uint32Array(n * n);
  for (const [, here] of chatsWith(conversations, words, who)) {
    for (const i of here) {
      chats[i]!++;
      for (const j of here) if (i < j) both[i * n + j]!++;
    }
  }
  const ties: { i: number; j: number; chats: number; score: number }[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const shared = both[i * n + j]!;
      if (shared < 2) continue;
      const lift = (shared * conversations.length) / (chats[i]! * chats[j]!);
      if (lift >= 1.5) ties.push({ i, j, chats: shared, score: shared * Math.log(lift) });
    }
  }
  ties.sort((a, b) => b.score - a.score || a.i - b.i || a.j - b.j);
  const kept = new Uint32Array(n);
  const most = ties[0]?.score ?? 1;
  return ties
    .filter(({ i, j }) => {
      const keep = kept[i]! < TIES || kept[j]! < TIES;
      if (keep) {
        kept[i]!++;
        kept[j]!++;
      }
      return keep;
    })
    .map(({ i, j, chats: shared, score }) => ({ a: words[i]!, b: words[j]!, chats: shared, strength: score / most }));
}

/** In how many chats each word was, period by period. */
export function wordsOverTime(conversations: readonly Conversation[], words: readonly string[], periods: readonly Period[], { who }: WordOptions = {}): number[][] {
  const rows = words.map(() => periods.map(() => 0));
  for (const [c, here] of chatsWith(conversations, words, who)) {
    const period = periodAt(periods, startOf(c));
    if (period >= 0) for (const i of here) rows[i]![period]!++;
  }
  return rows;
}

/** The first message that says the word. */
function sayer(c: Conversation, word: string, who?: Who): string {
  for (const m of c.messages) {
    if (who && (m.role === 'user') !== (who === 'you')) continue;
    if (!m.content.toLowerCase().includes(word)) continue;
    for (const w of wordsOf(m.content)) if (w === word) return m.id;
  }
  return c.messages[0]!.id;
}
