import { inlineText, parseBlocks, withoutCode, type Block } from './blocks';
import { exportableHighlights, highlightLine, messageHeading, metaFacts } from './common';
import type { ExportEntry, ExportOptions } from './types';

function blockToText(b: Block): string {
  switch (b.type) {
    case 'heading':
    case 'paragraph':
    case 'quote':
      return inlineText(b.inlines);
    case 'code':
      return b.text.split('\n').map((l) => `    ${l}`).join('\n');
    case 'list':
      return b.items.map((i) => `${'  '.repeat(i.depth)}${i.marker} ${inlineText(i.inlines)}`).join('\n');
    case 'table':
      return [b.header, ...b.rows].map((r) => r.map(inlineText).join(' | ')).join('\n');
    case 'rule':
      return '--------';
  }
}

export function renderText({ conversation: c, highlights }: ExportEntry, o: ExportOptions): string {
  const out: string[] = [c.title, '='.repeat(Math.min(Math.max(c.title.length, 8), 72)), ''];
  if (o.metadata) out.push(...metaFacts(c).map(([k, v]) => `${k}: ${v}`), '');
  for (const m of c.messages) {
    out.push(`[${messageHeading(c, m, o)}]`, '');
    const blocks = o.codeBlocks ? parseBlocks(m.content) : withoutCode(parseBlocks(m.content));
    out.push(blocks.map(blockToText).join('\n\n'), '', '');
  }
  const marks = o.highlights ? exportableHighlights({ conversation: c, highlights }) : [];
  if (marks.length) {
    out.push('Highlights and knowledge', '------------------------');
    for (const item of marks) {
      const h = highlightLine(item);
      out.push(`* ${h.label}: ${h.title}`);
      if (h.quote) out.push(`    "${h.quote.replace(/\s+/g, ' ')}"`);
      if (h.comment) out.push(`    Note: ${h.comment.replace(/\s+/g, ' ')}`);
    }
    out.push('');
  }
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}
