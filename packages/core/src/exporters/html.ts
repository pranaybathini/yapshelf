import { PROVIDER_LABELS } from '../schema';
import { roleHeading } from '../markdown';
import { parseBlocks, safeHref, withoutCode, type Block, type Inline } from './blocks';
import { exportableHighlights, firstWords, highlightLine, iso, messageSource, metaFacts } from './common';
import type { ExportEntry, ExportOptions } from './types';

export const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function inline(parts: readonly Inline[]): string {
  return parts
    .map((p) => {
      let html = escapeHtml(p.text);
      if (p.code) html = `<code>${html}</code>`;
      if (p.bold) html = `<strong>${html}</strong>`;
      if (p.italic) html = `<em>${html}</em>`;
      const href = safeHref(p.href);
      return href ? `<a href="${escapeHtml(href)}" rel="noopener noreferrer nofollow">${html}</a>` : html;
    })
    .join('');
}

function block(b: Block): string {
  switch (b.type) {
    case 'heading':
      // Message headings are h3; content headings sit below them and never skip a level.
      return `<h${Math.min(b.level + 3, 6)}>${inline(b.inlines)}</h${Math.min(b.level + 3, 6)}>`;
    case 'paragraph':
      return `<p>${inline(b.inlines)}</p>`;
    case 'quote':
      return `<blockquote>${inline(b.inlines)}</blockquote>`;
    case 'code':
      return `<pre><code${b.lang ? ` data-lang="${escapeHtml(b.lang)}"` : ''}>${escapeHtml(b.text)}</code></pre>`;
    case 'rule':
      return '<hr>';
    case 'list':
      return `<ul class="list">${b.items.map((i) => `<li style="margin-left:${i.depth * 1.25}rem"><span class="mk">${escapeHtml(i.marker)}</span> ${inline(i.inlines)}</li>`).join('')}</ul>`;
    case 'table':
      return `<div class="table"><table><thead><tr>${b.header.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${b.rows
        .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
        .join('')}</tbody></table></div>`;
  }
}

const CSS = `
:root{color-scheme:light dark;--bg:#fff;--fg:#14161f;--mute:#5a6178;--line:#e2e5ee;--soft:#f3f4f8;--accent:#4f46e5}
@media (prefers-color-scheme:dark){:root{--bg:#0e1017;--fg:#eceef6;--mute:#9ba2b8;--line:#2a2f40;--soft:#1d2130;--accent:#9aa1ff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.65 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:46rem;margin:0 auto;padding:3rem 1.25rem 5rem}
h1{font-size:1.75rem;line-height:1.25;letter-spacing:-.02em;margin:0 0 .5rem}
.meta{display:flex;flex-wrap:wrap;gap:.25rem 1.25rem;margin:0 0 2rem;padding:0 0 1.25rem;border-bottom:1px solid var(--line);color:var(--mute);font-size:.875rem}
.meta dt{display:inline;font-weight:600}.meta dd{display:inline;margin:0 0 0 .25rem}
nav.toc{margin:0 0 2rem;padding:1rem 1.25rem;background:var(--soft);border-radius:10px}nav.toc h2{font-size:.875rem;margin:0 0 .5rem}nav.toc ol{margin:0;padding-left:1.25rem}nav.toc a{color:var(--accent)}
article.msg{margin:0 0 1.75rem}article.msg.user{background:var(--soft);border:1px solid var(--line);border-radius:12px;padding:.75rem 1rem}
article.msg>header{display:flex;gap:.75rem;align-items:baseline;color:var(--mute);font-size:.8125rem;margin-bottom:.25rem}
article.msg h2{font-size:.875rem;margin:0;color:var(--fg)}
p{margin:.6em 0}h4,h5,h6{margin:1.1em 0 .4em}a{color:var(--accent)}
code{font:.875em ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:var(--soft);padding:.1em .35em;border-radius:4px}
pre{overflow:auto;margin:.8em 0;padding:.9rem 1rem;background:var(--soft);border:1px solid var(--line);border-radius:8px;line-height:1.5}pre code{padding:0;background:none}
blockquote{margin:.8em 0;padding:.1em 1rem;border-left:3px solid var(--line);color:var(--mute)}
ul.list{list-style:none;padding:0;margin:.6em 0}ul.list li{margin-top:.25rem}.mk{color:var(--mute);display:inline-block;min-width:1.25em}
.table{overflow:auto;margin:.8em 0}table{border-collapse:collapse;font-size:.9375rem}th,td{border:1px solid var(--line);padding:.35rem .65rem;text-align:left;vertical-align:top}th{background:var(--soft)}
hr{border:0;border-top:1px solid var(--line);margin:1.5rem 0}
section.hl{margin-top:3rem;padding-top:1.25rem;border-top:1px solid var(--line)}section.hl h2{font-size:1rem}section.hl li{margin:0 0 .9rem}section.hl .t{font-weight:600}
@media print{body{background:#fff;color:#000}main{max-width:none;padding:0}article.msg{break-inside:avoid-page}pre{white-space:pre-wrap}}
`;

export function renderHtml({ conversation: c, highlights }: ExportEntry, o: ExportOptions): string {
  const body: string[] = [`<h1>${escapeHtml(c.title)}</h1>`];
  if (o.metadata) body.push(`<dl class="meta">${metaFacts(c).map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join('')}</dl>`);
  if (o.toc && c.messages.length) {
    body.push(
      `<nav class="toc" aria-label="Contents"><h2>Contents</h2><ol>${c.messages
        .map((m, i) => `<li><a href="#m${i + 1}">${escapeHtml(roleHeading(c, m.role))}: ${escapeHtml(firstWords(m.content))}</a></li>`)
        .join('')}</ol></nav>`,
    );
  }
  c.messages.forEach((m, i) => {
    const blocks = parseBlocks(messageSource(m, { ...o, codeBlocks: true }));
    const shown = o.codeBlocks ? blocks : withoutCode(blocks);
    const time = o.timestamps && m.createdAt ? `<time datetime="${iso(m.createdAt)}">${escapeHtml(iso(m.createdAt)!)}</time>` : '';
    body.push(
      `<article class="msg ${m.role === 'user' ? 'user' : 'other'}" id="m${i + 1}"><header><h2>${escapeHtml(roleHeading(c, m.role))}</h2>${m.model ? `<span>${escapeHtml(m.model)}</span>` : ''}${time}</header>${shown.map(block).join('\n')}</article>`,
    );
  });
  const marks = o.highlights ? exportableHighlights({ conversation: c, highlights }) : [];
  if (marks.length) {
    body.push(
      `<section class="hl" aria-labelledby="hl"><h2 id="hl">Highlights and knowledge</h2><ul class="list">${marks
        .map((item) => {
          const h = highlightLine(item);
          return `<li><span class="t">${escapeHtml(h.label)}</span>: ${escapeHtml(h.title)}${h.quote ? `<blockquote>${escapeHtml(h.quote)}</blockquote>` : ''}${h.comment ? `<p>${escapeHtml(h.comment)}</p>` : ''}</li>`;
        })
        .join('')}</ul></section>`,
    );
  }
  const title = `${c.title} · ${PROVIDER_LABELS[c.provider]}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="generator" content="YapShelf">
<title>${escapeHtml(title)}</title>
<style>${CSS}</style>
</head>
<body>
<main>
${body.join('\n')}
</main>
</body>
</html>
`;
}
