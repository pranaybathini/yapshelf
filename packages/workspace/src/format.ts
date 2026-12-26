import { KNOWLEDGE_LABELS, type KnowledgeType, type Origin } from '@yapshelf/core/model';
import { PROVIDER_LABELS, type CaptureSource, type Conversation, type Provider } from '@yapshelf/core/schema';
import type { AvatarProps } from '@yapshelf/ui';

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
const dateFmt = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const timeFmt = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });
const numberFmt = new Intl.NumberFormat();

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 86_400_000],
  ['month', 30 * 86_400_000],
  ['week', 7 * 86_400_000],
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
];

export function relativeTime(ms: number, now = Date.now()): string {
  const diff = ms - now;
  for (const [unit, size] of STEPS) {
    if (Math.abs(diff) >= size) return rtf.format(Math.round(diff / size), unit);
  }
  return 'just now';
}

export const formatDate = (ms: number) => dateFmt.format(ms);
export const formatDateTime = (ms: number) => dateTimeFmt.format(ms);
export const formatTime = (ms: number) => timeFmt.format(ms);
const monthFmt = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
/** "March 2025" */
export const monthYear = (ms: number) => monthFmt.format(ms);
export const formatNumber = (n: number) => numberFmt.format(n);

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${formatNumber(n)} ${n === 1 ? one : many}`;
}

export function providerLabel(p: Provider): string {
  return PROVIDER_LABELS[p] ?? p;
}

const PROVIDER_AVATAR: Record<Provider, Pick<AvatarProps, 'monogram' | 'tone'>> = {
  chatgpt: { monogram: 'GP', tone: 'accent' },
  claude: { monogram: 'Cl', tone: 'warm' },
  'claude-code': { monogram: 'CC', tone: 'warm' },
  grok: { monogram: 'Gr', tone: 'neutral' },
  deepseek: { monogram: 'DS', tone: 'accent' },
  perplexity: { monogram: 'Pe', tone: 'accent' },
  copilot: { monogram: 'Co', tone: 'warm' },
  gemini: { monogram: 'Ge', tone: 'accent' },
  other: { monogram: 'Ot', tone: 'neutral' },
};

export function providerAvatar(p: Provider): Pick<AvatarProps, 'monogram' | 'tone' | 'label'> {
  return { label: providerLabel(p), ...(PROVIDER_AVATAR[p] ?? { tone: 'neutral' }) };
}

export function typeLabel(t: KnowledgeType): string {
  return KNOWLEDGE_LABELS[t];
}

export const ORIGIN_LABELS: Record<Origin, string> = {
  user: 'Written by you',
  highlight: 'Your highlight',
  extractor: 'Extracted',
  mcp: 'Added by an AI client (MCP)',
  import: 'Imported',
};

export const REVIEW_LABELS = { suggested: 'Waiting for review', approved: 'Approved', rejected: 'Rejected' } as const;

/** Leaves out pictures, also one that a short preview cut off halfway. */
export function withoutPictures(text: string): string {
  return text.replace(/!\[[^\]]*(?:\]\([^)]*(?:\)|$)|$)/g, '');
}

/** Removes pictures and Markdown emphasis marks so a stored quote matches the rendered text. */
export function displayQuote(quote: string): string {
  return withoutPictures(quote)
    .replace(/```[\w-]*\n?/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|\*|_|`|~~)/g, '')
    .replace(/^\s{0,3}(#{1,6}|>)\s?/gm, '')
    .trim();
}

/** How a conversation reached the library, as the end of "Saved … ". */
export const CAPTURE_LABELS: Record<CaptureSource, string> = {
  export: 'from an export file',
  'page-data': 'from the open chat',
  'page-dom': 'from the open chat, as shown on the page',
  selection: 'from a selected passage',
  backup: 'from a backup',
};

/** "Started 3 Dec 2026, 10:00, updated …. Saved … from the open chat." */
export function conversationDates(c: Pick<Conversation, 'createdAt' | 'updatedAt' | 'savedAt' | 'capturedVia'>): string {
  const parts: string[] = [];
  if (c.createdAt) parts.push(`Started ${formatDateTime(c.createdAt)}`);
  if (c.updatedAt && c.updatedAt !== c.createdAt) parts.push(`${parts.length ? 'updated' : 'Updated'} ${formatDateTime(c.updatedAt)}`);
  const saved = `Saved ${formatDateTime(c.savedAt)} ${CAPTURE_LABELS[c.capturedVia] ?? ''}`.trim();
  return parts.length ? `${parts.join(', ')}. ${saved}.` : `${saved}.`;
}

/** A long name with its middle left out, so that the start and the file type stay. */
export function shortName(name: string, max = 44): string {
  if (name.length <= max) return name;
  const end = Math.min(12, Math.floor(max / 3));
  return `${name.slice(0, max - end - 1)}…${name.slice(-end)}`;
}

/** The start of a text on one line, without the marks of Markdown. */
export function inShort(markdown: string, max: number): string {
  const text = displayQuote(markdown.slice(0, max * 8).replace(/^\s*[-*+]\s+(?:\[[ x]\]\s+)?/gim, ''))
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

/** The first thing you said in a chat, in plain words. A message with nothing but a picture is passed over. */
export function excerptOf(c: Pick<Conversation, 'messages'>, max = 280): string {
  for (const m of c.messages) {
    if (m.role !== 'user' && m.role !== 'excerpt') continue;
    const text = inShort(m.content.slice(0, max * 8).replace(/!?\[(?:image|file)\]\([^)\s]*(?:\)|$)/gi, ' '), max);
    if (text) return text;
  }
  return '';
}
