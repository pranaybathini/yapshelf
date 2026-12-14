/**
 * A small Markdown reader for the formats that need structure (HTML, PDF, Word, text).
 * It understands what chat assistants write: headings, paragraphs, lists, fenced code,
 * tables, quotes and rules, plus bold, italic, inline code and links. It never produces
 * HTML; every renderer escapes text itself.
 */

export interface Inline {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  href?: string;
}

export interface ListItem {
  depth: number;
  marker: string;
  inlines: Inline[];
}

export type Block =
  | { type: 'heading'; level: number; inlines: Inline[] }
  | { type: 'paragraph'; inlines: Inline[] }
  | { type: 'code'; lang: string; text: string }
  | { type: 'list'; items: ListItem[] }
  | { type: 'quote'; inlines: Inline[] }
  | { type: 'table'; header: Inline[][]; rows: Inline[][][] }
  | { type: 'rule' };

const URL_PART = '((?:[^()\\s]|\\([^()\\s]*\\))*)';
const INLINE = new RegExp(
  [
    `!\\[([^\\]]*)\\]\\(${URL_PART}[^)]*\\)`,
    `\\[([^\\]]+)\\]\\(${URL_PART}[^)]*\\)`,
    '(`+)([^`]+?)\\5',
    '\\*\\*([^*]+?)\\*\\*',
    '__([^_]+?)__',
    '\\*([^*\\s][^*]*?)\\*',
    '(?<![A-Za-z0-9])_([^_\\s][^_]*?)_(?![A-Za-z0-9])',
  ].join('|'),
  'g',
);

export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of source.matchAll(INLINE)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ text: source.slice(last, at) });
    if (m[1] !== undefined) out.push({ text: m[1] ? `[Image: ${m[1]}]` : '[Image]', italic: true });
    else if (m[3] !== undefined) out.push({ text: m[3], href: m[4] });
    else if (m[6] !== undefined) out.push({ text: m[6], code: true });
    else if (m[7] !== undefined || m[8] !== undefined) out.push({ text: (m[7] ?? m[8])!, bold: true });
    else out.push({ text: (m[9] ?? m[10])!, italic: true });
    last = at + m[0].length;
  }
  if (last < source.length) out.push({ text: source.slice(last) });
  return out.filter((i) => i.text !== '');
}

export function inlineText(inlines: readonly Inline[]): string {
  return inlines.map((i) => i.text).join('');
}

const FENCE = /^\s*(`{3,}|~{3,})\s*([\w+#.-]*)/;
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const LIST = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

function splitRow(line: string): string[] {
  let row = line.trim();
  if (row.startsWith('|')) row = row.slice(1);
  if (row.endsWith('|')) row = row.slice(0, -1);
  return row.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

const startsBlock = (line: string, next: string | undefined): boolean =>
  FENCE.test(line) || HEADING.test(line) || RULE.test(line) || LIST.test(line) || /^\s*>/.test(line) || (line.includes('|') && next !== undefined && TABLE_SEP.test(next));

export function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = FENCE.exec(line);
    if (fence) {
      const mark = fence[1]!;
      const body: string[] = [];
      i++;
      while (i < lines.length && !new RegExp(`^\\s*${mark[0] === '`' ? '`' : '~'}{${mark.length},}\\s*$`).test(lines[i]!)) body.push(lines[i++]!);
      i++; // closing fence (or end of input)
      blocks.push({ type: 'code', lang: fence[2] ?? '', text: body.join('\n') });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1]!.length, inlines: parseInline(heading[2]!) });
      i++;
      continue;
    }
    if (RULE.test(line)) {
      blocks.push({ type: 'rule' });
      i++;
      continue;
    }
    if (line.includes('|') && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]!)) {
      const header = splitRow(line).map(parseInline);
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && lines[i]!.includes('|') && lines[i]!.trim()) rows.push(splitRow(lines[i++]!).map(parseInline));
      blocks.push({ type: 'table', header, rows });
      continue;
    }
    if (/^\s*>/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i]!)) quote.push(lines[i++]!.replace(/^\s*>\s?/, ''));
      blocks.push({ type: 'quote', inlines: parseInline(quote.join(' ').trim()) });
      continue;
    }
    if (LIST.test(line)) {
      const items: ListItem[] = [];
      const counters: number[] = [];
      while (i < lines.length) {
        const m = LIST.exec(lines[i]!);
        if (m) {
          const depth = Math.min(Math.floor(m[1]!.replace(/\t/g, '  ').length / 2), 6);
          const ordered = /\d/.test(m[2]!);
          counters.length = depth + 1;
          counters[depth] = (counters[depth] ?? 0) + 1;
          items.push({ depth, marker: ordered ? `${counters[depth]}.` : '•', inlines: parseInline(m[3]!) });
          i++;
        } else if (lines[i]!.trim() && /^\s{2,}\S/.test(lines[i]!) && items.length && !startsBlock(lines[i]!, lines[i + 1])) {
          items[items.length - 1]!.inlines.push(...parseInline(` ${lines[i]!.trim()}`));
          i++;
        } else break;
      }
      blocks.push({ type: 'list', items });
      continue;
    }
    const para: string[] = [line.trim()];
    i++;
    while (i < lines.length && lines[i]!.trim() && !startsBlock(lines[i]!, lines[i + 1])) para.push(lines[i++]!.trim());
    blocks.push({ type: 'paragraph', inlines: parseInline(para.join(' ')) });
  }
  return blocks;
}

/** Replaces code blocks with a one-line note, for exports that leave code out. */
export function withoutCode(blocks: Block[]): Block[] {
  return blocks.map((b): Block => (b.type === 'code' ? { type: 'paragraph', inlines: [{ text: '[Code block omitted]', italic: true }] } : b));
}

/** Same, on raw Markdown text: each fenced block becomes one placeholder line. */
export function stripCodeFences(markdown: string): string {
  const out: string[] = [];
  let fence: string | undefined;
  for (const line of markdown.split('\n')) {
    const open = fence === undefined ? FENCE.exec(line) : null;
    if (open) {
      fence = open[1]!;
      out.push(`${/^\s*/.exec(line)![0]}[Code block omitted]`);
    } else if (fence !== undefined) {
      if (new RegExp(`^\\s*${fence[0] === '`' ? '`' : '~'}{${fence.length},}\\s*$`).test(line)) fence = undefined;
    } else out.push(line);
  }
  return out.join('\n');
}

const SAFE_LINK = /^(https?:|mailto:)/i;
export const safeHref = (href: string | undefined): string | undefined => (href && SAFE_LINK.test(href) ? href : undefined);
