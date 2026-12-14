import { exportableHighlights, firstWords, highlightLine, iso, messageHeading, messageSource } from './common';
import type { ExportEntry, ExportOptions } from './types';
import { roleHeading } from '../markdown';

const yaml = (v: string) => JSON.stringify(v);

export function renderMarkdown({ conversation: c, highlights }: ExportEntry, o: ExportOptions): string {
  const out: string[] = [];
  if (o.metadata) {
    out.push('---', `title: ${yaml(c.title)}`, `provider: ${c.provider}`, `kind: ${c.kind}`);
    if (c.url) out.push(`url: ${yaml(c.url)}`);
    if (c.createdAt) out.push(`created: ${iso(c.createdAt)}`);
    if (c.updatedAt) out.push(`updated: ${iso(c.updatedAt)}`);
    out.push(`saved: ${iso(c.savedAt)}`, `messages: ${c.messages.length}`, '---', '');
  }
  out.push(`# ${c.title}`, '');
  if (o.toc && c.messages.length) {
    out.push('## Contents', '');
    c.messages.forEach((m, i) => out.push(`${i + 1}. ${roleHeading(c, m.role)}: ${firstWords(m.content)}`));
    out.push('');
  }
  for (const m of c.messages) out.push(`## ${messageHeading(c, m, o)}`, '', messageSource(m, o), '');
  const marks = o.highlights ? exportableHighlights({ conversation: c, highlights }) : [];
  if (marks.length) {
    out.push('## Highlights and knowledge', '');
    for (const item of marks) {
      const h = highlightLine(item);
      out.push(`- **${h.label}**: ${h.title}`);
      if (h.quote) out.push(`  > ${h.quote.replace(/\n+/g, ' ')}`);
      if (h.comment) out.push(`  Note: ${h.comment.replace(/\n+/g, ' ')}`);
    }
    out.push('');
  }
  return `${out.join('\n').trimEnd()}\n`;
}
