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
  td.remove(['style', 'script', 'noscript', 'template', 'textarea', 'input', 'select']);
  // Buttons are controls, except when an image is wrapped in one (click to enlarge).
  td.remove((node) => node.nodeName === 'BUTTON' && !(node as HTMLElement).querySelector('img'));
  // Parts ChatGPT itself leaves out when you press Copy.
  td.remove((node) => (node as HTMLElement).getAttribute?.('data-markdown-copy') === 'exclude');
  td.remove((node) => node.nodeName.toLowerCase() === 'svg');
  td.remove((node) => {
    const el = node as HTMLElement;
    return el.getAttribute?.('aria-hidden') === 'true' || el.hasAttribute?.('hidden') || el.classList?.contains('sr-only');
  });
  // Documents, code and other rich blocks: ChatGPT puts the Markdown of the block in
  // an attribute (this is what its own Copy button uses), so use that instead of the layout.
  td.addRule('richBlock', {
    filter: (node) => {
      const el = node as HTMLElement;
      return el.getAttribute?.('data-markdown-copy') === 'rich-block' && !!el.getAttribute('data-markdown-copy-text')?.trim();
    },
    replacement: (_content, node) => `\n\n${(node as HTMLElement).getAttribute('data-markdown-copy-text')!.trim()}\n\n`,
  });
  // Code blocks without a <code> tag: the code is the biggest block inside, and a short
  // one-word block beside it (such as "python") is the language label.
  td.addRule('plainPre', {
    filter: (node) => node.nodeName === 'PRE' && !node.querySelector('code'),
    replacement: (_content, node) => {
      const BLOCKS = new Set(['DIV', 'P', 'PRE', 'SECTION', 'HEADER', 'FOOTER']);
      let el = node as HTMLElement;
      let lang = '';
      for (;;) {
        const kids = Array.from(el.children).filter((c) => (c.textContent ?? '').trim());
        if (!kids.some((k) => BLOCKS.has(k.nodeName))) break;
        const sorted = [...kids].sort((a, b) => (b.textContent ?? '').length - (a.textContent ?? '').length);
        for (const small of sorted.slice(1)) {
          const label = (small.textContent ?? '').trim();
          if (!lang && /^[\w+#.-]{1,20}$/.test(label)) lang = label.toLowerCase().replace(/^plaintext$/, '');
        }
        el = sorted[0] as HTMLElement;
      }
      const text = (el.textContent ?? '').replace(/\n$/, '');
      if (!text.trim()) return '';
      const ticks = '`'.repeat(Math.max(2, ...Array.from(text.matchAll(/`+/g), (m) => m[0].length)) + 1);
      return `\n\n${ticks}${lang}\n${text}\n${ticks}\n\n`;
    },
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
