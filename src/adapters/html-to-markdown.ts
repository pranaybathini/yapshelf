import TurndownService from 'turndown';
// @ts-expect-error: the GFM plugin ships without types.
import { gfm } from 'turndown-plugin-gfm';

let service: TurndownService | undefined;

function getService(): TurndownService {
  if (service) return service;
  const td = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
    emDelimiter: '*',
  });
  td.use(gfm);
  // Page chrome that sits inside message bubbles: copy buttons, icons, hidden labels.
  td.remove(['button', 'style', 'script', 'noscript', 'template', 'textarea', 'input', 'select']);
  td.remove((node) => node.nodeName.toLowerCase() === 'svg');
  td.remove((node) => {
    const el = node as HTMLElement;
    return el.getAttribute?.('aria-hidden') === 'true' || el.hasAttribute?.('hidden') || el.classList?.contains('sr-only');
  });
  // Code blocks: keep the language from `language-xyz` and avoid fence collisions.
  td.addRule('fencedCode', {
    filter: (node) => node.nodeName === 'PRE' && !!node.querySelector('code'),
    replacement: (_content, node) => {
      const code = (node as HTMLElement).querySelector('code')!;
      const lang = (/language-([\w+-]+)/.exec(code.className)?.[1] ?? '').replace(/^plaintext$/, '');
      const text = (code.textContent ?? '').replace(/\n$/, '');
      const longest = Math.max(2, ...Array.from(text.matchAll(/`+/g), (m) => m[0].length));
      const ticks = '`'.repeat(longest + 1);
      return `\n\n${ticks}${lang}\n${text}\n${ticks}\n\n`;
    },
  });
  // Images: keep alt text and https sources only, never data: or blob: URLs.
  td.addRule('safeImages', {
    filter: 'img',
    replacement: (_content, node) => {
      const img = node as HTMLImageElement;
      const alt = (img.getAttribute('alt') ?? '').replace(/[[\]]/g, '').trim() || 'image';
      const src = img.getAttribute('src') ?? '';
      return src.startsWith('https://') ? `![${alt}](${src})` : `*[${alt}]*`;
    },
  });
  service = td;
  return td;
}

/** Converts a message element to Markdown without changing the page. */
export function elementToMarkdown(element: Element): string {
  const clone = element.cloneNode(true) as Element;
  return getService().turndown(clone as HTMLElement).trim();
}

/** Converts the user's current text selection to Markdown, or returns null. */
export function selectionToMarkdown(selection: Selection | null): string | null {
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
  const container = document.createElement('div');
  for (let i = 0; i < selection.rangeCount; i++) {
    container.appendChild(selection.getRangeAt(i).cloneContents());
  }
  const md = getService().turndown(container).trim();
  return md || selection.toString().trim() || null;
}
