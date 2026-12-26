/** Keeps only elements that are not inside another element of the same list. */
export function outermost(elements: Element[]): Element[] {
  const matched = new Set(elements);
  return elements.filter(el => {
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      if (matched.has(parent)) return false;
    }
    return true;
  });
}

const BLOCK = new Set(['P', 'DIV', 'LI', 'UL', 'OL', 'PRE', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TR', 'TABLE', 'SECTION', 'ARTICLE']);
const SKIP = new Set(['BUTTON', 'SVG', 'svg', 'STYLE', 'SCRIPT', 'NOSCRIPT', 'TEMPLATE', 'TEXTAREA', 'INPUT', 'SELECT']);

/**
 * Plain text with line breaks preserved, for messages the user typed. It does not rely
 * on layout (innerText), so it behaves the same in a background tab and in tests:
 * text nodes keep their own newlines, <br> and block elements add line breaks, and
 * buttons and hidden labels are left out.
 */
export function plainText(element: Element): string {
  let out = '';
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      out += node.nodeValue ?? '';
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as Element;
    if (SKIP.has(el.nodeName) || el.getAttribute('aria-hidden') === 'true' || el.hasAttribute('hidden') || el.classList.contains('sr-only') || el.getAttribute('data-markdown-copy') === 'exclude') {
      return;
    }
    if (el.nodeName === 'BR') {
      out += '\n';
      return;
    }
    const block = BLOCK.has(el.nodeName);
    const gap = el.nodeName === 'P' ? '\n\n' : '\n';
    if (block && out && !out.endsWith(gap)) out = out.replace(/\n*$/, gap);
    for (const child of Array.from(el.childNodes)) walk(child);
    if (block && !out.endsWith(gap)) out = out.replace(/\n*$/, gap);
  };
  walk(element);
  return out
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function stripTitleSuffix(title: string, suffixes: string[]): string {
  let t = title.trim();
  for (const s of suffixes) {
    for (const sep of [' - ', ' | ', ' – ', ' — ']) {
      if (t.endsWith(`${sep}${s}`)) t = t.slice(0, -(sep.length + s.length)).trim();
    }
  }
  return suffixes.includes(t) ? '' : t;
}

export function firstLine(text: string, max = 80): string {
  const line = text.split('\n').find((l) => l.trim())?.trim() ?? '';
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}
