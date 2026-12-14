import { KNOWLEDGE_LABELS, type KnowledgeItem } from '../model';
import { PROVIDER_LABELS, type Conversation, type Message } from '../schema';
import { roleHeading } from '../markdown';
import { stripCodeFences } from './blocks';
import type { ExportEntry, ExportOptions } from './types';

export const iso = (ms: number | undefined): string | undefined => (ms === undefined ? undefined : new Date(ms).toISOString());

/** Highlights worth exporting: never rejected suggestions. */
export function exportableHighlights(entry: ExportEntry): KnowledgeItem[] {
  return entry.highlights.filter((i) => i.review !== 'rejected');
}

export function highlightLine(item: KnowledgeItem): { label: string; title: string; quote?: string; comment?: string } {
  const quote = item.anchor?.quote?.trim();
  return { label: KNOWLEDGE_LABELS[item.type], title: item.title, quote: quote || undefined, comment: item.comment?.trim() || undefined };
}

export function metaFacts(c: Conversation): [string, string][] {
  const facts: [string, string][] = [['Provider', PROVIDER_LABELS[c.provider]], ['Messages', String(c.messages.length)]];
  if (c.createdAt) facts.push(['Started', iso(c.createdAt)!]);
  if (c.updatedAt) facts.push(['Updated', iso(c.updatedAt)!]);
  facts.push(['Saved', iso(c.savedAt)!]);
  if (c.url) facts.push(['Source', c.url]);
  return facts;
}

/** The text of a message as the readable formats show it. */
export function messageSource(m: Message, o: ExportOptions): string {
  return o.codeBlocks ? m.content.trim() : stripCodeFences(m.content.trim());
}

export function messageHeading(c: Conversation, m: Message, o: ExportOptions): string {
  const extra = [m.model, o.timestamps ? iso(m.createdAt) : undefined].filter(Boolean).join(', ');
  return `${roleHeading(c, m.role)}${extra ? ` (${extra})` : ''}`;
}

export function firstWords(text: string, max = 60): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > max ? `${oneLine.slice(0, max - 1).trimEnd()}…` : oneLine;
}
