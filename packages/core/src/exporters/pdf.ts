import { zlibSync } from 'fflate';
import { PROVIDER_LABELS } from '../schema';
import { roleHeading } from '../markdown';
import { inlineText, parseBlocks, withoutCode, type Block } from './blocks';
import { exportableHighlights, highlightLine, iso, messageSource, metaFacts } from './common';
import type { ExportEntry, ExportOptions } from './types';

/**
 * A small PDF 1.4 writer: A4 pages, the standard Helvetica and Courier fonts (nothing is
 * embedded), a cover page, a running header and "Page N of M" footers. Text is limited to
 * the Western European character set the standard fonts cover; anything else prints as "?"
 * (the JSON, HTML and Word exports keep every character).
 */

type FontKey = 'F1' | 'F2' | 'F3' | 'F4';
interface Line {
  text: string;
  font: FontKey;
  size: number;
  x: number;
  /** Space above the line, in points. */
  before: number;
  color?: [number, number, number];
  shade?: boolean;
}

const PAGE = { w: 595.28, h: 841.89, left: 56, right: 56, top: 64, bottom: 66 };
const BODY_W = PAGE.w - PAGE.left - PAGE.right;

// Helvetica advance widths for ASCII 32..126, in 1/1000 em.
const HELV = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

const WIN_ANSI: Record<number, number> = {
  0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x2026: 0x85, 0x20ac: 0x80, 0x2122: 0x99,
};

/** Maps text to single bytes in WinAnsiEncoding; unsupported characters become "?". */
export function toWinAnsi(text: string): string {
  let out = '';
  for (const ch of text.replace(/\t/g, '    ').replace(/[\u00a0\u2007\u202f]/g, ' ')) {
    const code = ch.codePointAt(0)!;
    if (code >= 32 && code <= 126) out += ch;
    else if (code >= 0xa1 && code <= 0xff) out += ch;
    else if (WIN_ANSI[code] !== undefined) out += String.fromCharCode(WIN_ANSI[code]!);
    else if (code === 10) out += '\n';
    else out += code < 32 ? '' : '?';
  }
  return out;
}

function charWidth(ch: string, font: FontKey): number {
  if (font === 'F3') return 600;
  const code = ch.charCodeAt(0);
  const w = code >= 32 && code <= 126 ? HELV[code - 32]! : 556;
  return font === 'F2' ? w * 1.07 : w;
}

export function textWidth(text: string, font: FontKey, size: number): number {
  let w = 0;
  for (const ch of text) w += charWidth(ch, font);
  return (w * size) / 1000;
}

function wrap(text: string, font: FontKey, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/(?<= )/)) {
      let w = word;
      if (textWidth((line + w).trimEnd(), font, size) <= width) {
        line += w;
        continue;
      }
      if (line.trim()) lines.push(line.trimEnd());
      // A word longer than the line (a URL) is broken wherever it fits.
      while (textWidth(w.trimEnd(), font, size) > width) {
        let cut = w.length - 1;
        while (cut > 1 && textWidth(w.slice(0, cut), font, size) > width) cut--;
        lines.push(w.slice(0, cut));
        w = w.slice(cut);
      }
      line = w;
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

const GREY: [number, number, number] = [0.42, 0.43, 0.48];

class Layout {
  lines: Line[] = [];
  add(text: string, font: FontKey, size: number, x: number, before: number, extra: Partial<Line> = {}): void {
    const cleaned = toWinAnsi(text);
    const parts = font === 'F3' ? cleaned.split('\n').flatMap((l) => wrap(l, font, size, BODY_W - x)) : wrap(cleaned, font, size, BODY_W - x);
    parts.forEach((p, i) => this.lines.push({ text: p, font, size, x, before: i === 0 ? before : 0, ...extra }));
  }
}

function layoutBlocks(layout: Layout, blocks: Block[]): void {
  for (const b of blocks) {
    switch (b.type) {
      case 'heading':
        layout.add(inlineText(b.inlines), 'F2', b.level <= 2 ? 13 : 11.5, 0, 12);
        break;
      case 'paragraph':
        layout.add(inlineText(b.inlines), 'F1', 10.5, 0, 6);
        break;
      case 'quote':
        layout.add(inlineText(b.inlines), 'F4', 10.5, 14, 6, { color: GREY });
        break;
      case 'code': {
        const rows = b.text.split('\n');
        layout.add(rows.join('\n') || ' ', 'F3', 9, 8, 8, { shade: true });
        break;
      }
      case 'list':
        b.items.forEach((item, i) => layout.add(`${item.marker} ${inlineText(item.inlines)}`, 'F1', 10.5, 10 + item.depth * 14, i === 0 ? 6 : 2));
        break;
      case 'table':
        [b.header, ...b.rows].forEach((row, i) => layout.add(row.map(inlineText).join('   |   '), i === 0 ? 'F2' : 'F1', 10, 6, i === 0 ? 8 : 2));
        break;
      case 'rule':
        layout.add('________________________________', 'F1', 10.5, 0, 6, { color: GREY });
        break;
    }
  }
}

const pdfString = (s: string): string => `(${s.replace(/[\\()]/g, '\\$&').replace(/\r/g, '\\r').replace(/[\u0080-\u00ff]/g, (c) => `\\${c.charCodeAt(0).toString(8).padStart(3, '0')}`)})`;
const num = (n: number): string => (Math.round(n * 100) / 100).toString();
const latin1 = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff);

export function renderPdf({ conversation: c, highlights }: ExportEntry, o: ExportOptions, now: Date): Uint8Array {
  const body = new Layout();
  for (const m of c.messages) {
    const label = `${roleHeading(c, m.role)}${m.model ? `  ${m.model}` : ''}${o.timestamps && m.createdAt ? `  ${iso(m.createdAt)}` : ''}`;
    body.add(label, 'F2', 10, 0, 18, { color: m.role === 'user' ? GREY : [0.1, 0.1, 0.14] });
    const blocks = parseBlocks(messageSource(m, { ...o, codeBlocks: true }));
    layoutBlocks(body, o.codeBlocks ? blocks : withoutCode(blocks));
  }
  const marks = o.highlights ? exportableHighlights({ conversation: c, highlights }) : [];
  if (marks.length) {
    body.add('Highlights and knowledge', 'F2', 13, 0, 28);
    for (const item of marks) {
      const h = highlightLine(item);
      body.add(`${h.label}: ${h.title}`, 'F2', 10.5, 0, 10);
      if (h.quote) body.add(h.quote, 'F4', 10, 14, 3, { color: GREY });
      if (h.comment) body.add(`Note: ${h.comment}`, 'F1', 10, 14, 3);
    }
  }

  // Page 1 is the cover.
  const cover = new Layout();
  cover.add(c.title, 'F2', 24, 0, 0);
  cover.add(`${PROVIDER_LABELS[c.provider]} conversation`, 'F1', 12, 0, 8, { color: GREY });
  if (o.metadata) for (const [k, v] of metaFacts(c)) cover.add(`${k}: ${v}`, 'F1', 10.5, 0, 6);
  cover.add(`Exported from YapShelf on ${now.toISOString().slice(0, 10)}`, 'F1', 9.5, 0, 28, { color: GREY });

  const pages: { lines: (Line & { y: number })[] }[] = [];
  const place = (layout: Layout, startTop: number, newPageBefore: boolean) => {
    let page = newPageBefore || !pages.length ? { lines: [] as (Line & { y: number })[] } : pages[pages.length - 1]!;
    if (page !== pages[pages.length - 1]) pages.push(page);
    let y = PAGE.h - startTop;
    for (const line of layout.lines) {
      const lead = line.size * 1.32;
      const need = (page.lines.length ? line.before : 0) + lead;
      if (y - need < PAGE.bottom) {
        page = { lines: [] };
        pages.push(page);
        y = PAGE.h - PAGE.top;
        y -= lead;
      } else y -= need;
      page.lines.push({ ...line, y });
    }
  };
  place(cover, 180, true);
  place(body, PAGE.top, true);

  const total = pages.length;
  const encoder = (s: string) => latin1(s);

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const write = (data: Uint8Array | string) => {
    const bytes = typeof data === 'string' ? encoder(data) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, content: Uint8Array | string) => {
    offsets[id] = length;
    write(`${id} 0 obj\n`);
    write(content);
    write('\nendobj\n');
  };

  write('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  const FONT_BASE = 3;
  const fonts: [FontKey, string][] = [['F1', 'Helvetica'], ['F2', 'Helvetica-Bold'], ['F3', 'Courier'], ['F4', 'Helvetica-Oblique']];
  const firstPageId = FONT_BASE + fonts.length;
  const pageIds = pages.map((_, i) => firstPageId + i * 2);
  const infoId = firstPageId + pages.length * 2;

  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${total} >>`);
  fonts.forEach(([, name], i) => object(FONT_BASE + i, `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`));

  const fontRes = fonts.map(([key], i) => `/${key} ${FONT_BASE + i} 0 R`).join(' ');
  pages.forEach((page, index) => {
    const ops: string[] = [];
    for (const line of page.lines) {
      if (line.shade) {
        ops.push(`0.95 0.95 0.965 rg ${num(PAGE.left + line.x - 6)} ${num(line.y - line.size * 0.32)} ${num(BODY_W - line.x + 12)} ${num(line.size * 1.32)} re f`);
      }
      const [r, g, b] = line.color ?? [0.08, 0.08, 0.1];
      ops.push(`BT /${line.font} ${num(line.size)} Tf ${num(r)} ${num(g)} ${num(b)} rg ${num(PAGE.left + line.x)} ${num(line.y)} Td ${pdfString(line.text)} Tj ET`);
    }
    // Running header (not on the cover) and footer.
    if (index > 0) ops.push(`BT /F1 8.5 Tf 0.42 0.43 0.48 rg ${num(PAGE.left)} ${num(PAGE.h - 36)} Td ${pdfString(toWinAnsi(c.title).slice(0, 90))} Tj ET`);
    ops.push(`0.85 0.85 0.88 RG 0.5 w ${num(PAGE.left)} 50 m ${num(PAGE.w - PAGE.right)} 50 l S`);
    ops.push(`BT /F1 8.5 Tf 0.42 0.43 0.48 rg ${num(PAGE.left)} 36 Td ${pdfString('YapShelf')} Tj ET`);
    const footer = `Page ${index + 1} of ${total}`;
    ops.push(`BT /F1 8.5 Tf 0.42 0.43 0.48 rg ${num(PAGE.w - PAGE.right - textWidth(footer, 'F1', 8.5))} 36 Td ${pdfString(footer)} Tj ET`);

    const stream = zlibSync(latin1(ops.join('\n')), { level: 6 });
    const pageId = pageIds[index]!;
    object(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(PAGE.w)} ${num(PAGE.h)}] /Resources << /Font << ${fontRes} >> >> /Contents ${pageId + 1} 0 R >>`);
    offsets[pageId + 1] = length;
    write(`${pageId + 1} 0 obj\n<< /Length ${stream.length} /Filter /FlateDecode >>\nstream\n`);
    write(stream);
    write('\nendstream\nendobj\n');
  });

  const stamp = `D:${now.toISOString().replace(/[-:T]/g, '').slice(0, 14)}Z`;
  object(infoId, `<< /Title ${pdfString(toWinAnsi(c.title).slice(0, 200))} /Producer (YapShelf) /Creator (YapShelf) /CreationDate (${stamp}) >>`);

  const xrefAt = length;
  const count = infoId + 1;
  write(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++) write(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  write(`trailer\n<< /Size ${count} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}
