import { strFromU8, unzipSync, unzlibSync } from 'fflate';
import { parseBlocks, parseInline, stripCodeFences } from '../../src/exporters/blocks';
import { csvCell } from '../../src/exporters/csv';
import { buildExport, DEFAULT_EXPORT_OPTIONS, plannedFiles, renderEntries, type ExportEntry, type ExportOptions } from '../../src/exporters';
import { toWinAnsi } from '../../src/exporters/pdf';
import type { KnowledgeItem } from '../../src/model';
import type { Conversation } from '../../src/schema';

const NOW = new Date(Date.UTC(2026, 11, 14, 9, 30));
const CODE = '```ts\nconst a = 1 < 2 && "x";\nconsole.log(a);\n```';

function conv(over: Partial<Conversation> = {}): Conversation {
  return {
    id: 'chatgpt:abc',
    provider: 'chatgpt',
    sourceId: 'abc',
    kind: 'conversation',
    title: 'Plan, "quoted" & <b>tagged</b>',
    url: 'https://chatgpt.com/c/abc',
    createdAt: Date.UTC(2026, 0, 2, 3, 4, 5),
    updatedAt: Date.UTC(2026, 0, 3),
    savedAt: Date.UTC(2026, 0, 4),
    capturedVia: 'page-dom',
    schemaVersion: 1,
    messages: [
      { id: 'm1', role: 'user', content: 'Explain a < b, then "quote" me,\nacross two lines.', createdAt: Date.UTC(2026, 0, 2, 3, 4, 5) },
      {
        id: 'm2',
        role: 'assistant',
        model: 'gpt-4o',
        createdAt: Date.UTC(2026, 0, 2, 3, 5),
        content: `# Answer\n\nSome **bold**, *italic*, \`code\` and a [link](https://example.com) and [bad](javascript:alert(1)).\n\n- one\n  - nested\n- two\n\n1. first\n2. second\n\n${CODE}\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n> quoted\n\n<script>alert(1)</script>\n\nUnicode: café — “smart” … 日本語`,
      },
      { id: 'm3', role: 'user', content: '=HYPERLINK("http://evil","x")' },
    ],
    ...over,
  };
}

function item(over: Partial<KnowledgeItem> = {}): KnowledgeItem {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    type: 'decision',
    title: 'Use oak',
    content: 'Use oak worktops',
    comment: 'Agreed with Sam',
    conversationId: 'chatgpt:abc',
    anchor: { messageId: 'm2', quote: 'Some bold', quoteHash: 'h' },
    origin: 'highlight',
    review: 'approved',
    contentHash: 'x',
    createdAt: 1,
    updatedAt: 1,
    ...over,
  } as KnowledgeItem;
}

const entry = (c = conv(), highlights: KnowledgeItem[] = [item()]): ExportEntry => ({ conversation: c, highlights });
const O = (over: Partial<ExportOptions> = {}): ExportOptions => ({ ...DEFAULT_EXPORT_OPTIONS, ...over });
const text = (bytes: Uint8Array) => strFromU8(bytes);

/** Minimal CSV reader (RFC 4180) for round-trip checks. */
function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = input.startsWith(String.fromCharCode(0xfeff)) ? input.slice(1) : input;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && s[i + 1] === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else cell += ch;
  }
  return rows;
}

describe('markdown reader', () => {
  it('reads headings, lists, code, tables and quotes', () => {
    const blocks = parseBlocks(`# T\n\ntext\n\n- a\n  - b\n\n${CODE}\n\n| x | y |\n| - | - |\n| 1 | 2 |\n\n> q`);
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'paragraph', 'list', 'code', 'table', 'quote']);
    const list = blocks[2]!;
    expect(list.type === 'list' && list.items.map((i) => i.depth)).toEqual([0, 1]);
    expect(blocks[3]).toMatchObject({ type: 'code', lang: 'ts', text: 'const a = 1 < 2 && "x";\nconsole.log(a);' });
  });
  it('keeps unclosed code fences and never throws on odd input', () => {
    expect(parseBlocks('```\nopen')[0]).toMatchObject({ type: 'code', text: 'open' });
    expect(() => parseBlocks('|||\n\n***\n- \n> ')).not.toThrow();
  });
  it('reads inline formatting and turns images into text', () => {
    expect(parseInline('a **b** *c* `d` [e](https://x.y) ![alt](http://img)')).toEqual([
      { text: 'a ' }, { text: 'b', bold: true }, { text: ' ' }, { text: 'c', italic: true }, { text: ' ' }, { text: 'd', code: true }, { text: ' ' },
      { text: 'e', href: 'https://x.y' }, { text: ' ' }, { text: '[Image: alt]', italic: true },
    ]);
  });
  it('removes code fences from raw Markdown', () => {
    expect(stripCodeFences(`before\n${CODE}\nafter`)).toBe('before\n[Code block omitted]\nafter');
  });
});

describe('Markdown export', () => {
  it('writes front matter, messages and highlights', () => {
    const md = text(renderEntries([entry()], 'md', O(), NOW));
    expect(md.startsWith('---\ntitle: ')).toBe(true);
    expect(md).toContain('## You (2026-01-02T03:04:05.000Z)');
    expect(md).toContain('## ChatGPT (gpt-4o, 2026-01-02T03:05:00.000Z)');
    expect(md).toContain('## Highlights and knowledge');
    expect(md).toContain('- **Decision**: Use oak');
    expect(md).toContain('> Some bold');
    expect(md).toContain(CODE);
  });
  it('honours every option', () => {
    const md = text(renderEntries([entry()], 'md', O({ metadata: false, timestamps: false, highlights: false, codeBlocks: false, toc: true }), NOW));
    expect(md.startsWith('# ')).toBe(true);
    expect(md).not.toContain('2026-01-02T');
    expect(md).not.toContain('Highlights and knowledge');
    expect(md).not.toContain('const a');
    expect(md).toContain('[Code block omitted]');
    expect(md).toContain('## Contents');
  });
  it('leaves out rejected highlights', () => {
    const md = text(renderEntries([entry(conv(), [item({ review: 'rejected' })])], 'md', O(), NOW));
    expect(md).not.toContain('Highlights and knowledge');
  });
});

describe('plain text export', () => {
  it('has no Markdown markers and indents code', () => {
    const t = text(renderEntries([entry()], 'txt', O(), NOW));
    expect(t).not.toMatch(/\*\*|^#|```/m);
    expect(t).toContain('    const a = 1 < 2 && "x";');
    expect(t).toContain('• one');
    expect(t).toContain('1. first');
    expect(t).toContain('a | b');
  });
});

describe('CSV export', () => {
  it('writes one row per message and round-trips awkward text', () => {
    const c = conv();
    const bytes = renderEntries([entry(c)], 'csv', O(), NOW);
    const raw = text(bytes);
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(raw.endsWith('\r\n')).toBe(true);
    const rows = parseCsv(raw);
    expect(rows[0]).toEqual(['conversation_id', 'title', 'provider', 'message_index', 'message_id', 'role', 'model', 'timestamp', 'characters', 'content']);
    expect(rows).toHaveLength(1 + c.messages.length);
    expect(rows[1]![1]).toBe(c.title);
    expect(rows[1]![9]).toBe(c.messages[0]!.content);
    expect(rows[2]![9]).toBe(c.messages[1]!.content);
    expect(rows[2]![8]).toBe(String(c.messages[1]!.content.length));
  });
  it('stops spreadsheet formulas but keeps list bullets', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('@x')).toBe("'@x");
    expect(csvCell('-5')).toBe("'-5");
    expect(csvCell('- a bullet')).toBe('- a bullet');
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
  });
});

describe('JSON export', () => {
  it('keeps every message exactly as saved', () => {
    const c = conv();
    const parsed = JSON.parse(text(renderEntries([entry(c)], 'json', O(), NOW)));
    expect(parsed).toMatchObject({ format: 'yapshelf-conversations', version: 1, count: 1, exportedAt: NOW.toISOString() });
    const out = parsed.conversations[0];
    expect(out.messages.map((m: { content: string }) => m.content)).toEqual(c.messages.map((m) => m.content));
    expect(out.messages[1]).toMatchObject({ id: 'm2', role: 'assistant', model: 'gpt-4o', createdAt: c.messages[1]!.createdAt });
    expect(out.highlights[0]).toMatchObject({ type: 'decision', title: 'Use oak', messageId: 'm2', quote: 'Some bold' });
  });
  it('can leave out timestamps and highlights', () => {
    const out = JSON.parse(text(renderEntries([entry()], 'json', O({ timestamps: false, highlights: false }), NOW))).conversations[0];
    expect(out.messages[0].createdAt).toBeUndefined();
    expect(out.highlights).toBeUndefined();
  });
});

describe('HTML export', () => {
  const html = text(renderEntries([entry()], 'html', O({ toc: true }), NOW));
  it('is a complete self-contained page', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain("default-src 'none'");
    expect(html).toContain('<h1>Plan, &quot;quoted&quot; &amp; &lt;b&gt;tagged&lt;/b&gt;</h1>');
    expect(html).toContain('<nav class="toc"');
    expect(html).not.toMatch(/<script|<link|<img|src=|@import|url\(/i);
  });
  it('escapes message HTML and drops unsafe links', () => {
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('<a href="https://example.com" rel="noopener noreferrer nofollow">link</a>');
    expect(html).toContain('<code data-lang="ts">const a = 1 &lt; 2 &amp;&amp; &quot;x&quot;;');
    expect(html).toContain('<table>');
  });
});

describe('PDF export', () => {
  function readPdf(bytes: Uint8Array) {
    const raw = Buffer.from(bytes).toString('latin1');
    expect(raw.startsWith('%PDF-1.4')).toBe(true);
    expect(raw.trimEnd().endsWith('%%EOF')).toBe(true);
    const xref = Number(/startxref\n(\d+)\n%%EOF/.exec(raw)![1]);
    expect(raw.slice(xref, xref + 4)).toBe('xref');
    const size = Number(/xref\n0 (\d+)\n/.exec(raw)![1]);
    const entries = [...raw.slice(xref).matchAll(/(\d{10}) (\d{5}) ([nf]) \n/g)];
    expect(entries).toHaveLength(size);
    entries.slice(1).forEach((m, i) => {
      const at = Number(m[1]);
      expect(raw.slice(at, at + String(i + 1).length + 6)).toBe(`${i + 1} 0 obj`);
    });
    const pages = Number(/\/Count (\d+)/.exec(raw)![1]);
    // Inflate each content stream and gather the text it draws.
    const streams: string[] = [];
    for (const m of raw.matchAll(/stream\n([\s\S]*?)\nendstream/g)) {
      streams.push(Buffer.from(unzlibSync(Uint8Array.from(m[1]!, (ch) => ch.charCodeAt(0)))).toString('latin1'));
    }
    return { raw, pages, streams };
  }

  it('is a valid, paginated PDF with a cover and page numbers', () => {
    const { pages, streams } = readPdf(renderEntries([entry()], 'pdf', O(), NOW));
    expect(pages).toBeGreaterThanOrEqual(2);
    expect(streams).toHaveLength(pages);
    expect(streams[0]).toContain('(Plan, "quoted" & <b>tagged</b>)');
    expect(streams.join('\n')).toContain(`(Page 2 of ${pages})`);
    expect(streams.join('\n')).toContain('(const a = 1 < 2 && "x";)');
  });
  it('flows a long conversation onto many pages without losing messages', () => {
    const long = conv({ messages: Array.from({ length: 120 }, (_, i) => ({ id: `m${i}`, role: i % 2 ? 'assistant' : 'user', content: `Message number ${i} ${'word '.repeat(60)}` })) });
    const { pages, streams } = readPdf(renderEntries([entry(long, [])], 'pdf', O(), NOW));
    expect(pages).toBeGreaterThan(10);
    const all = streams.join('\n');
    for (const i of [0, 59, 119]) expect(all).toContain(`Message number ${i} `);
  });
  it('maps typography to the standard font and marks what it cannot show', () => {
    expect(toWinAnsi('café — “x” … 日本')).toBe('café \x97 \x93x\x94 \x85 ??');
  });
});

describe('Word export', () => {
  const files = unzipSync(renderEntries([entry()], 'docx', O(), NOW));
  const xml = (name: string) => strFromU8(files[name]!);
  it('has the parts Word needs', () => {
    expect(Object.keys(files).sort()).toEqual(['[Content_Types].xml', '_rels/.rels', 'docProps/core.xml', 'word/_rels/document.xml.rels', 'word/document.xml', 'word/styles.xml']);
    expect(xml('[Content_Types].xml')).toContain('wordprocessingml.document.main+xml');
  });
  it('writes well-formed text with escaping', () => {
    const doc = xml('word/document.xml');
    expect(doc).toContain('Plan, &quot;quoted&quot; &amp; &lt;b&gt;tagged&lt;/b&gt;');
    expect(doc).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(doc).not.toContain('<script');
    expect(doc).toContain('w:pStyle w:val="Heading2"');
    expect(doc).toContain('w:pStyle w:val="Code"');
    expect(doc).toContain('<w:tbl>');
    // Tags balance (a cheap well-formedness check; textutil verifies it for real).
    const open = (doc.match(/<w:p>|<w:p /g) ?? []).length;
    expect(open).toBe((doc.match(/<\/w:p>/g) ?? []).length);
  });
});

describe('building a download', () => {
  const two = [entry(), entry(conv({ id: 'claude:z', provider: 'claude', sourceId: 'z', title: 'Second' }), [])];

  it('returns the file itself for one conversation in one format', () => {
    const f = buildExport({ entries: [entry()], formats: ['md'], options: O(), now: NOW });
    expect(f.name).toBe('2026-01-03 Plan, quoted & b tagged b.md');
    expect(f.mime).toContain('markdown');
  });
  it('uses the chosen file name', () => {
    expect(buildExport({ entries: [entry()], formats: ['pdf'], options: O(), baseName: 'My: report', now: NOW }).name).toBe('My report.pdf');
  });
  it('zips several formats into folders', () => {
    const f = buildExport({ entries: [entry()], formats: ['md', 'pdf', 'csv'], options: O(), now: NOW });
    expect(f.name).toBe('yapshelf-export-2026-12-14.zip');
    expect(f.mime).toBe('application/zip');
    expect(Object.keys(unzipSync(f.data)).sort()).toEqual([
      'yapshelf-export-2026-12-14/csv/2026-01-03 Plan, quoted & b tagged b.csv',
      'yapshelf-export-2026-12-14/markdown/2026-01-03 Plan, quoted & b tagged b.md',
      'yapshelf-export-2026-12-14/pdf/2026-01-03 Plan, quoted & b tagged b.pdf',
    ]);
  });
  it('puts many conversations into one CSV and one JSON, and one file each otherwise', () => {
    const plan = plannedFiles({ entries: two, formats: ['csv', 'json', 'md'] });
    expect(plan.map((p) => p.path)).toEqual([
      'markdown/2026-01-03 Plan, quoted & b tagged b.md',
      'markdown/2026-01-03 Second.md',
      'csv/conversations.csv',
      'json/conversations.json',
    ].sort((a, b) => plan.findIndex((p) => p.path === a) - plan.findIndex((p) => p.path === b)));
    const json = JSON.parse(text(unzipSync(buildExport({ entries: two, formats: ['json', 'md'], options: O(), now: NOW }).data)['yapshelf-export-2026-12-14/json/conversations.json']!));
    expect(json.count).toBe(2);
    const csv = parseCsv(text(renderEntries(two, 'csv', O(), NOW)));
    expect(csv).toHaveLength(1 + 6);
  });
  it('keeps names unique and refuses empty requests', () => {
    const same = [entry(), entry()];
    const names = plannedFiles({ entries: same, formats: ['md'] }).map((p) => p.path);
    expect(new Set(names).size).toBe(2);
    expect(() => buildExport({ entries: [], formats: ['md'], options: O() })).toThrow(/at least one conversation/);
    expect(() => buildExport({ entries: [entry()], formats: [], options: O() })).toThrow(/at least one format/);
  });
});
