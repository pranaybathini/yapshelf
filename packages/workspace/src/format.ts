import { KNOWLEDGE_LABELS, type KnowledgeType, type Origin } from '@yapshelf/core/model';
import { PROVIDER_LABELS, type Provider } from '@yapshelf/core/schema';
import type { AvatarProps } from '@yapshelf/ui';

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
const dateFmt = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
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

/** Removes Markdown emphasis marks so a stored quote matches the rendered text. */
export function displayQuote(quote: string): string {
  return quote
    .replace(/```[\w-]*\n?/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|\*|_|`|~~)/g, '')
    .replace(/^\s{0,3}(#{1,6}|>)\s?/gm, '')
    .trim();
}
