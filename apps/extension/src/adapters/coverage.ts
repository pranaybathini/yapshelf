import type { Conversation } from '@yapshelf/core/schema';
import { outermost } from './dom';

/** Page text that is not message text: controls, hidden labels and styles. */
const SKIP = new Set(['BUTTON', 'SVG', 'svg', 'STYLE', 'SCRIPT', 'NOSCRIPT', 'TEMPLATE', 'TEXTAREA', 'INPUT', 'SELECT']);

/** Characters of text a reader would see inside `el`, ignoring controls and hidden labels. */
export function visibleTextLength(el: Element): number {
  let n = 0;
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      n += (node.nodeValue ?? '').replace(/\s+/g, ' ').trim().length;
      return;
    }
    if (node.nodeType !== 1) return;
    const e = node as Element;
    if (SKIP.has(e.nodeName) || e.getAttribute('aria-hidden') === 'true' || e.hasAttribute('hidden') || e.classList.contains('sr-only')) return;
    for (const child of Array.from(e.childNodes)) walk(child);
  };
  walk(el);
  return n;
}

/** The text of a saved message without Markdown scaffolding that the page never shows. */
function savedTextLength(content: string): number {
  return content
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^(```|~~~)[^\n]*$/gm, '')
    .replace(/[*_`#>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim().length;
}

function commonAncestor(elements: Element[]): Element | null {
  if (elements.length === 0) return null;
  let at: Element | null = elements[0]!;
  while (at && !elements.every((e) => at!.contains(e))) at = at.parentElement;
  return at;
}

/** Below this share of the page's text, a copy is reported as probably missing parts. */
export const MIN_COVERAGE = 0.7;
/** Too little text on the page to judge. */
const MIN_PAGE_CHARS = 200;

/**
 * Compares what was saved with the text the page shows in the chat area. It knows nothing about a
 * site's markup, so it still works after the site changes it: if a message type, a code block or a
 * whole turn is silently dropped, the copy holds far less than the page does. Returns a warning, or
 * null when the copy covers the page (or the page cannot be judged).
 */
export function coverageWarning(doc: Document, messageSelector: string, conversation: Conversation): string | null {
  const elements = outermost(Array.from(doc.querySelectorAll(messageSelector)));
  const root = commonAncestor(elements);
  if (!root) return null;
  const onPage = visibleTextLength(root);
  if (onPage < MIN_PAGE_CHARS) return null;
  const saved = conversation.messages.reduce((sum, m) => sum + savedTextLength(m.content), 0);
  // The page can hold more than the messages (timestamps, labels), so only a large shortfall counts.
  if (saved >= onPage * MIN_COVERAGE) return null;
  const percent = Math.round((saved / onPage) * 100);
  return `The saved copy holds only about ${percent}% of the text on this page, so some of it was probably not read (the site may have changed its layout). Check it before relying on it.`;
}
