import { strToU8, zipSync } from 'fflate';
import { roleHeading } from '../markdown';
import { parseBlocks, withoutCode, type Block, type Inline } from './blocks';
import { exportableHighlights, highlightLine, iso, messageSource, metaFacts } from './common';
import type { ExportEntry, ExportOptions } from './types';

/**
 * A Word document (.docx) built directly: a zip of a few XML parts. It uses real styles
 * (Title, Heading 1 to 3, Quote, Code), so headings show in Word's navigation pane and the
 * text stays editable. No external relationships, so nothing is fetched when it opens.
 */

// eslint-disable-next-line no-control-regex
const INVALID_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g;
const esc = (s: string): string => s.replace(INVALID_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

function run(text: string, fmt: { b?: boolean; i?: boolean; code?: boolean; link?: boolean; color?: string; size?: number } = {}): string {
  const props: string[] = [];
  if (fmt.code) props.push('<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/>');
  if (fmt.b) props.push('<w:b/>');
  if (fmt.i) props.push('<w:i/>');
  if (fmt.color || fmt.link) props.push(`<w:color w:val="${fmt.link ? '1F5FBF' : fmt.color}"/>`);
  if (fmt.size) props.push(`<w:sz w:val="${fmt.size}"/>`);
  if (fmt.link) props.push('<w:u w:val="single"/>');
  const rPr = props.length ? `<w:rPr>${props.join('')}</w:rPr>` : '';
  // Tabs and line breaks need their own elements; everything else is literal text.
  const parts = text.split(/(\t|\n)/).map((part) => (part === '\t' ? '<w:tab/>' : part === '\n' ? '<w:br/>' : `<w:t xml:space="preserve">${esc(part)}</w:t>`));
  return `<w:r>${rPr}${parts.join('')}</w:r>`;
}

function inlineRuns(inlines: readonly Inline[], base: { i?: boolean; color?: string } = {}): string {
  return inlines
    .map((p) => {
      const link = p.href && /^(https?:|mailto:)/i.test(p.href);
      const suffix = link && p.href !== p.text ? ` (${p.href})` : '';
      return run(p.text + suffix, { b: p.bold, i: p.italic || base.i, code: p.code, link: !!link, color: base.color });
    })
    .join('');
}

const para = (style: string | undefined, runs: string, extra = ''): string =>
  `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}</w:pPr>${runs}</w:p>`;

function blockXml(b: Block): string {
  switch (b.type) {
    case 'heading':
      return para(`Heading${Math.min(b.level + 1, 3)}`, inlineRuns(b.inlines));
    case 'paragraph':
      return para(undefined, inlineRuns(b.inlines));
    case 'quote':
      return para('Quote', inlineRuns(b.inlines));
    case 'code':
      return b.text
        .split('\n')
        .map((line) => para('Code', run(line || ' ', { code: true })))
        .join('');
    case 'rule':
      return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="BBBBC4"/></w:pBdr></w:pPr></w:p>';
    case 'list':
      return b.items
        .map((i) => para('ListLine', run(`${i.marker}\t`) + inlineRuns(i.inlines), `<w:ind w:left="${360 + i.depth * 360}" w:hanging="300"/>`))
        .join('');
    case 'table': {
      const cell = (c: Inline[], head: boolean) =>
        `<w:tc><w:tcPr><w:tcBorders>${['top', 'left', 'bottom', 'right'].map((s) => `<w:${s} w:val="single" w:sz="4" w:color="C9C9D2"/>`).join('')}</w:tcBorders>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="EFEFF3"/>' : ''}</w:tcPr>${para(undefined, head ? c.map((p) => run(p.text, { b: true })).join('') : inlineRuns(c))}</w:tc>`;
      const rows = [b.header, ...b.rows];
      const width = Math.max(...rows.map((r) => r.length), 1);
      const row = (r: Inline[][], head: boolean) => `<w:tr>${Array.from({ length: width }, (_, i) => cell(r[i] ?? [], head)).join('')}</w:tr>`;
      return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tblGrid>${'<w:gridCol/>'.repeat(width)}</w:tblGrid>${rows.map((r, i) => row(r, i === 0)).join('')}</w:tbl>${para(undefined, '')}`;
    }
  }
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles ${NS}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="160"/></w:pPr><w:rPr><w:b/><w:sz w:val="48"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="60"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="23"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:ind w:left="480"/></w:pPr><w:rPr><w:i/><w:color w:val="5C5C68"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F3F3F6"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="120"/></w:pPr><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/><w:sz w:val="18"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListLine"><w:name w:val="List Line"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="40"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Meta"><w:name w:val="Meta"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="40"/></w:pPr><w:rPr><w:color w:val="5C5C68"/><w:sz w:val="20"/></w:rPr></w:style>
</w:styles>`;

export function renderDocx({ conversation: c, highlights }: ExportEntry, o: ExportOptions, now: Date): Uint8Array {
  const body: string[] = [para('Title', run(c.title))];
  if (o.metadata) for (const [k, v] of metaFacts(c)) body.push(para('Meta', run(`${k}: `, { b: true }) + run(v)));
  for (const m of c.messages) {
    const label = `${roleHeading(c, m.role)}${m.model ? ` · ${m.model}` : ''}${o.timestamps && m.createdAt ? ` · ${iso(m.createdAt)}` : ''}`;
    body.push(para('Heading2', run(label)));
    const blocks = parseBlocks(messageSource(m, { ...o, codeBlocks: true }));
    body.push(...(o.codeBlocks ? blocks : withoutCode(blocks)).map(blockXml));
  }
  const marks = o.highlights ? exportableHighlights({ conversation: c, highlights }) : [];
  if (marks.length) {
    body.push(para('Heading1', run('Highlights and knowledge')));
    for (const item of marks) {
      const h = highlightLine(item);
      body.push(para(undefined, run(`${h.label}: `, { b: true }) + run(h.title)));
      if (h.quote) body.push(para('Quote', run(h.quote)));
      if (h.comment) body.push(para('Meta', run(`Note: ${h.comment}`)));
    }
  }
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${NS}><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1304" w:right="1247" w:bottom="1304" w:left="1247" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;

  const parts: Record<string, string> = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'word/document.xml': document,
    'word/styles.xml': STYLES,
    'docProps/core.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(c.title)}</dc:title><dc:creator>YapShelf</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now.toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`,
  };
  const files: Record<string, Uint8Array> = {};
  for (const [name, xml] of Object.entries(parts)) files[name] = strToU8(xml);
  return zipSync(files, { level: 6, mtime: now });
}
