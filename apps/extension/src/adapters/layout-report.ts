/**
 * An outline of a chat page for a bug report: tag names, attribute names and nesting, with no
 * text and no personal content. Pasted into an issue, it lets the adapter be fixed against the
 * real markup without anyone sharing a conversation.
 */

const MAX_LINES = 400;
const MAX_DEPTH = 14;
/** Attributes whose short, word-like values describe structure rather than content. */
const VALUE_ATTRS = new Set(['role', 'data-testid', 'data-message-author-role', 'data-conversation-role', 'data-is-streaming', 'data-markdown-copy', 'data-turn', 'aria-live']);
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'svg', 'PATH', 'path']);

function describe(el: Element): string {
  const parts: string[] = [el.nodeName.toLowerCase()];
  for (const attr of Array.from(el.attributes)) {
    if (attr.name === 'class' || attr.name === 'style' || attr.name === 'id') continue;
    if (VALUE_ATTRS.has(attr.name) && /^[A-Za-z][A-Za-z0-9_-]{0,30}$/.test(attr.value.replace(/\d+/g, ''))) {
      parts.push(`${attr.name}="${attr.value.replace(/\d+/g, '#')}"`);
    } else if (attr.name.startsWith('data-') || attr.name.startsWith('aria-') || attr.name === 'role') {
      parts.push(attr.name);
    }
  }
  const classes = Array.from(el.classList).filter((c) => c === 'sr-only' || /^(markdown|prose|cm-[a-z]+|hljs|whitespace-pre-wrap)$/.test(c));
  if (classes.length) parts.push(`.${classes.join('.')}`);
  const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3).reduce((s, n) => s + (n.nodeValue ?? '').trim().length, 0);
  if (own) parts.push(`text(${own < 20 ? '<20' : own < 200 ? '<200' : '200+'})`);
  return parts.join(' ');
}

/** The ancestor shared by the matched elements, or `main`/`body` when nothing matched. */
function matchAll(doc: Document, selector: string): Element[] | null {
  try {
    return Array.from(doc.querySelectorAll(selector));
  } catch {
    return null;
  }
}

function rootFor(doc: Document, selector: string): Element {
  const matched = matchAll(doc, selector) ?? [];
  if (matched.length) {
    let at: Element | null = matched[0]!;
    while (at && !matched.every((e) => at!.contains(e))) at = at.parentElement;
    if (at) return at.parentElement ?? at;
  }
  return doc.querySelector('main') ?? doc.body;
}

export function layoutReport(doc: Document, messageSelector: string, info: { host: string; version: string }): string {
  const root = rootFor(doc, messageSelector);
  const found = matchAll(doc, messageSelector);
  const matches = found ? found.length : -1;
  const lines: string[] = [];
  let truncated = false;
  const walk = (el: Element, depth: number) => {
    if (lines.length >= MAX_LINES) {
      truncated = true;
      return;
    }
    lines.push(`${'  '.repeat(depth)}${describe(el)}`);
    if (depth >= MAX_DEPTH) return;
    // Repeated siblings with the same outline are shown once, with a count.
    let previous = '';
    let repeats = 0;
    const kids = Array.from(el.children).filter((c) => !SKIP.has(c.nodeName));
    const flush = () => {
      if (repeats > 0) lines.push(`${'  '.repeat(depth + 1)}… ×${repeats} more like it`);
      repeats = 0;
    };
    for (const kid of kids) {
      const sig = describe(kid) + kid.children.length;
      if (sig === previous) {
        repeats++;
        continue;
      }
      flush();
      previous = sig;
      walk(kid, depth + 1);
    }
    flush();
  };
  walk(root, 0);
  return [
    'YapShelf page layout report (no conversation text, only structure)',
    `site: ${info.host}`,
    `extension: ${info.version}`,
    `message selector matched: ${matches} element${matches === 1 ? '' : 's'}`,
    '',
    ...lines,
    ...(truncated ? ['… outline cut at 400 lines'] : []),
  ].join('\n');
}
