import { ConversationCache } from './memo';
import type { Conversation, Provider } from './schema';
import { CJK, splitCode, WORD } from './text';
import { keepWordsOf, wordsIn } from './words';

/**
 * Counts and library statistics, computed from saved conversations only. Pure functions: nothing
 * is stored and nothing leaves the device.
 *
 * Characters and words are exact counts of the text. Tokens are an ESTIMATE: no tokenizer is
 * bundled, and ChatGPT and Claude each count differently. Show them with a "≈" and say so.
 */

export interface TextStats {
  /** Unicode characters (a letter outside the Basic Multilingual Plane counts once). */
  characters: number;
  words: number;
  /** Estimated, see the note above. */
  tokens: number;
  codeBlocks: number;
  codeLines: number;
}

export const EMPTY_STATS: Readonly<TextStats> = { characters: 0, words: 0, tokens: 0, codeBlocks: 0, codeLines: 0 };

/** Average reading speed in words per minute for prose. */
export const WORDS_PER_MINUTE = 220;

function codePoints(text: string): number {
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    // Count a surrogate pair once.
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) i++;
    n++;
  }
  return n;
}

/**
 * Rough token estimate: about one token per four characters of prose, one per three in code,
 * and one per CJK character. It tracks real tokenizers to within roughly 15% on English text.
 */
function estimateTokens(prose: string, code: string): number {
  const cjk = (prose.match(CJK) ?? []).length;
  const rest = prose.replace(CJK, ' ');
  return Math.ceil(codePoints(rest.trim()) / 4 + codePoints(code.trim()) / 3 + cjk);
}

/** Counts for one piece of Markdown or plain text. */
export function textStats(text: string): TextStats {
  if (!text) return { ...EMPTY_STATS };
  const { prose, code, blocks: codeBlocks, lines: codeLines } = splitCode(text);
  const wordText = prose.replace(CJK, ' x ');
  return {
    characters: codePoints(text),
    words: (wordText.match(WORD) ?? []).length + (code.match(WORD) ?? []).length,
    tokens: estimateTokens(prose, code),
    codeBlocks,
    codeLines,
  };
}

export function addStats(a: TextStats, b: TextStats): TextStats {
  return {
    characters: a.characters + b.characters,
    words: a.words + b.words,
    tokens: a.tokens + b.tokens,
    codeBlocks: a.codeBlocks + b.codeBlocks,
    codeLines: a.codeLines + b.codeLines,
  };
}

export function readingMinutes(words: number): number {
  return words <= 0 ? 0 : Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export interface ConversationStats extends TextStats {
  messages: number;
  prompts: number;
  replies: number;
  /** Counts for what you wrote and what the assistant wrote. */
  yours: TextStats;
  theirs: TextStats;
  minutes: number;
}

type CountedConversation = Pick<Conversation, 'messages'>;

/** Per-message stats are cached by message object, so recounting a library after a small change is cheap. */
const cache = new WeakMap<object, TextStats>();

function messageStats(m: Conversation['messages'][number]): TextStats {
  let s = cache.get(m);
  if (!s) {
    s = textStats(m.content);
    cache.set(m, s);
  }
  return s;
}

function computeConversationStats(c: CountedConversation): ConversationStats {
  let yours: TextStats = { ...EMPTY_STATS };
  let theirs: TextStats = { ...EMPTY_STATS };
  let prompts = 0;
  let replies = 0;
  for (const m of c.messages) {
    if (m.role === 'user') {
      prompts++;
      yours = addStats(yours, messageStats(m));
    } else {
      replies++;
      theirs = addStats(theirs, messageStats(m));
    }
  }
  const total = addStats(yours, theirs);
  return { ...total, messages: c.messages.length, prompts, replies, yours, theirs, minutes: readingMinutes(total.words) };
}

/** Stats per conversation, kept until that conversation changes. */
const facts = new ConversationCache<ConversationStats>();

export function conversationStats(c: CountedConversation): ConversationStats {
  return computeConversationStats(c);
}

/** Context windows people ask about. They are sizes, not model names, which change too often to list. */
export const CONTEXT_WINDOWS = [8_000, 32_000, 128_000, 200_000, 1_000_000] as const;
export type ContextWindow = (typeof CONTEXT_WINDOWS)[number];
export const DEFAULT_CONTEXT_WINDOW: ContextWindow = 128_000;

export type ContextLevel = 'ok' | 'high' | 'full';

/** How much of a context window the whole conversation would use, as a 0 to 1+ fraction. */
export function contextUse(tokens: number, window: number): { fraction: number; level: ContextLevel } {
  const fraction = window > 0 ? tokens / window : 0;
  return { fraction, level: fraction >= 1 ? 'full' : fraction >= 0.75 ? 'high' : 'ok' };
}

// ---------------------------------------------------------------------------------------
// Library statistics

export interface MonthCount {
  /** `YYYY-MM` in local time. */
  month: string;
  conversations: number;
  words: number;
}

export interface LibraryStats extends TextStats {
  conversations: number;
  messages: number;
  byProvider: { provider: Provider | 'clips'; conversations: number; words: number; tokens: number }[];
  /** The last twelve months ending at `now`, oldest first, with zeros for quiet months. */
  byMonth: MonthCount[];
  longest: { id: string; title: string; words: number; tokens: number; messages: number }[];
  /** Words that recur across the most conversations. */
  topTerms: { term: string; conversations: number }[];
  /** Minutes to read everything. */
  minutes: number;
}

function monthKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export interface LibraryStatsOptions {
  now?: number;
  longest?: number;
  terms?: number;
}

/** Totals and breakdowns for a whole library. Top terms ignore code blocks and common words. */
export function libraryStats(conversations: readonly Conversation[], opts: LibraryStatsOptions = {}): LibraryStats {
  const now = opts.now ?? Date.now();
  let total: TextStats = { ...EMPTY_STATS };
  let messages = 0;
  const providers = new Map<string, { conversations: number; words: number; tokens: number }>();
  const months = new Map<string, MonthCount>();
  const df = new Map<string, number>();
  const rows: LibraryStats['longest'] = [];

  const end = new Date(now);
  for (let i = 11; i >= 0; i--) {
    const d = new Date(end.getFullYear(), end.getMonth() - i, 1);
    const key = monthKey(d.getTime());
    months.set(key, { month: key, conversations: 0, words: 0 });
  }

  for (const c of conversations) {
    const s = facts.get(c, () => computeConversationStats(c));
    total = addStats(total, s);
    messages += s.messages;

    const pKey = c.kind === 'clip' ? 'clips' : c.provider;
    const p = providers.get(pKey) ?? { conversations: 0, words: 0, tokens: 0 };
    p.conversations++;
    p.words += s.words;
    p.tokens += s.tokens;
    providers.set(pKey, p);

    const m = months.get(monthKey(c.savedAt));
    if (m) {
      m.conversations++;
      m.words += s.words;
    }
    rows.push({ id: c.id, title: c.title, words: s.words, tokens: s.tokens, messages: s.messages });

    for (const w of wordsIn(c).words) df.set(w, (df.get(w) ?? 0) + 1);
  }

  const ids = new Set(conversations.map((c) => c.id));
  facts.retain(ids);
  keepWordsOf(ids);

  const topTerms = [...df.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, opts.terms ?? 14)
    .map(([term, n]) => ({ term, conversations: n }));

  return {
    ...total,
    conversations: conversations.length,
    messages,
    byProvider: [...providers.entries()]
      .map(([provider, v]) => ({ provider: provider as Provider | 'clips', ...v }))
      .sort((a, b) => b.conversations - a.conversations),
    byMonth: [...months.values()],
    longest: rows.sort((a, b) => b.words - a.words).slice(0, opts.longest ?? 5),
    topTerms,
    minutes: readingMinutes(total.words),
  };
}
