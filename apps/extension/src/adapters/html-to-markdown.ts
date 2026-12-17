import { destination, pictureKey } from './media';
import { plainText } from './dom';
import TurndownService from 'turndown';
// @ts-expect-error: the GFM plugin ships without types.
import { gfm } from 'turndown-plugin-gfm';

let service: TurndownService | undefined;

/** Editors that draw a line of code as its own element. */
const LINE_CLASS = /(^|\s)(cm-line|view-line|line)(\s|$)/;

/** True when the element's children are the lines of a code block, one per child. */
function isCodeLines(el: Element): boolean {
  const kids = Array.from(el.children);
  return kids.length > 0 && kids.every((k) => LINE_CLASS.test(k.className?.toString() ?? ''));
}

/**
 * The text of a code block with its line breaks. `textContent` joins lines that sit in separate
 * blocks (`<div class="cm-line">`) with nothing between them, which runs the whole block together.
 */
export function codeText(element: Element): string {
  let out = '';
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      out += node.nodeValue ?? '';
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as Element;
    if (el.nodeName === 'BR') {
      out += '\n';
      return;
    }
    if (LINE_CLASS.test(el.className?.toString() ?? '')) {
      // A line is its own line even when empty; its <br> only holds the empty line open.
      const start = out.length;
      for (const child of Array.from(el.childNodes)) walk(child);
      out = out.slice(0, start) + out.slice(start).replace(/\n$/, '') + '\n';
      return;
    }
    const block = el.nodeName === 'DIV' || el.nodeName === 'P' || el.nodeName === 'LI';
    if (block && out && !out.endsWith('\n')) out += '\n';
    for (const child of Array.from(el.childNodes)) walk(child);
    if (block && out && !out.endsWith('\n')) out += '\n';
  };
  walk(element);
  return out;
}

function fence(text: string, lang: string): string {
  let longest = 2;
  for (const run of text.matchAll(/`+/g)) longest = Math.max(longest, run[0].length);
  const ticks = '`'.repeat(longest + 1);
  return `\n\n${ticks}${lang}\n${text}\n${ticks}\n\n`;
}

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
  // Code blocks without a <code> tag (editor widgets): the code is the biggest block inside, and a
  // short one-word block beside it (such as "python") is the language label. Editors such as
  // CodeMirror put each line in its own block, so stop at the block whose children are the lines.
  td.addRule('plainPre', {
    filter: (node) => node.nodeName === 'PRE' && !node.querySelector('code'),
    replacement: (_content, node) => {
      const BLOCKS = new Set(['DIV', 'P', 'PRE', 'SECTION', 'HEADER', 'FOOTER']);
      let el = node as HTMLElement;
      let lang = '';
      for (;;) {
        if (isCodeLines(el)) break;
        const kids = Array.from(el.children).filter((c) => (c.textContent ?? '').trim());
        if (!kids.some((k) => BLOCKS.has(k.nodeName))) break;
        const sorted = [...kids].sort((a, b) => (b.textContent ?? '').length - (a.textContent ?? '').length);
        const rest = sorted.slice(1);
        // Beside the code there may only be short labels; anything else means these are lines of code.
        const labels = rest.map((k) => (k.textContent ?? '').trim());
        if (
          !labels.every((l) => /^[\w+#.-]{1,20}$/.test(l)) ||
          rest.some((k) => k.className && k.className === sorted[0]!.className)
        )
          break;
        for (const label of labels) if (!lang) lang = label.toLowerCase().replace(/^plaintext$/, '');
        el = sorted[0] as HTMLElement;
      }
      const text = codeText(el).replace(/\n$/, '');
      if (!text.trim()) return '';
      return fence(text, lang);
    },
  });
  // Code blocks: keep the language from `language-xyz` and avoid fence collisions.
  td.addRule('fencedCode', {
    filter: (node) => node.nodeName === 'PRE' && !!node.querySelector('code'),
    replacement: (_content, node) => {
      const code = (node as HTMLElement).querySelector('code')!;
      const lang = (/language-([\w+-]+)/.exec(code.className)?.[1] ?? '').replace(/^plaintext$/, '');
      return fence(codeText(code).replace(/\n$/, ''), lang);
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
  return richMarkdown(element, element.ownerDocument.URL);
}

export function richMarkdown(element: Element, base: string, clean?: (clone: Element) => void): string {
  const inert = element.ownerDocument.implementation.createHTMLDocument('');
  const clone = inert.importNode(element, true) as Element;
  const originals = element.querySelectorAll('img');
  clone.querySelectorAll('img').forEach((img, i) => {
    img.setAttribute('src', pictureKey(originals[i]!, base));
  });
  clean?.(clone);
  for (const a of clone.querySelectorAll('a')) {
    const url = destination(a.getAttribute('href') ?? '', base);
    if (!url) {
      a.removeAttribute('href');
      continue;
    }
    a.setAttribute('href', url);
    if (!a.textContent?.trim() && !a.querySelector('img')) a.textContent = a.getAttribute('aria-label') || url;
  }
  for (const node of clone.querySelectorAll(
    'button:not(:has(img,a)),[hidden],[aria-hidden="true"],.sr-only,[data-markdown-copy="exclude"]',
  ))
    node.remove();
  for (const node of clone.querySelectorAll('button')) node.replaceWith(...node.childNodes);
  return getService()
    .turndown(clone as HTMLElement)
    .trim();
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

export function turnMarkdown(el: Element, base: string, user: boolean) {
  if (user && !el.querySelector('a,img,pre,code,ul,ol,strong,em,table')) return plainText(el);
  return richMarkdown(el, base);
}
