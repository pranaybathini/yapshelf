import { destination, pictureKey } from './media';
import { plainText } from './dom';
import TurndownService from 'turndown';
// @ts-expect-error: the GFM plugin ships without types.
import { strikethrough } from 'turndown-plugin-gfm';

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
  td.use(strikethrough);
  td.addRule('task', {
    filter: (node) => node.nodeName === 'INPUT' && (node as HTMLInputElement).type === 'checkbox' && !!node.closest('li'),
    replacement: (_content, node) => ((node as HTMLInputElement).checked ? '[x] ' : '[ ] '),
  });
  // Turndown processes children first. Preserve their inline Markdown but never
  // let paragraph boundaries or literal pipes split a GFM row into new cells.
  const cells = new WeakMap<Node, string>();
  td.addRule('cell', {
    filter: ['th', 'td'],
    replacement(content, node) {
      cells.set(node, content.trim().replace(/[ \t]*[\r\n]+[ \t]*/g, ' ').replace(/\|/g, '\\|'));
      return '';
    },
  });
  td.addRule('table', {
    filter: 'table',
    replacement(_content, node) {
      const table = node as HTMLTableElement;
      const rows = Array.from(table.querySelectorAll('tr'))
        .filter(row => row.closest('table') === table)
        .map(row => Array.from(row.children).filter(c => c.matches('th,td')));
      const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
      if (!width) return _content;
      const header = rows[0]!;
      const line = (value: (i: number) => string) =>
        '| ' + Array.from({ length: width }, (_, i) => value(i)).join(' | ') + ' |';
      const lines = rows.map(row => line(i => cells.get(row[i]!) ?? ''));
      if (!header.some(c => c.matches('th') || c.closest('thead'))) lines.unshift(line(() => ''));
      lines.splice(1, 0, line(i => {
        const align = header[i]?.getAttribute('align')?.toLowerCase();
        return align === 'right' ? '---:' : align === 'center' ? ':---:' : align === 'left' ? ':---' : '---';
      }));
      return '\n\n' + [_content.trim(), lines.join('\n')].filter(Boolean).join('\n\n') + '\n\n';
    },
  });
  td.addRule('tex', {
    filter: node => node.matches('.katex, math') && !!node.querySelector('annotation[encoding="application/x-tex"]'),
    replacement(_content, node) {
      const el = node as Element;
      const tex = el.querySelector('annotation[encoding="application/x-tex"]')!.textContent!.trim();
      return el.closest('.katex-display, math[display="block"]') ? '\n\n$$\n' + tex + '\n$$\n\n' : '$' + tex + '$';
    },
  });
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
      return pictureMarkdown(img, img.getAttribute('src') ?? '');
    },
  });
  service = td;
  return td;
}

export function pictureMarkdown(img: HTMLImageElement, src: string) {
  const alt = (img.getAttribute('alt') ?? '').replace(/[[\]\\]/g, '').replace(/\s+/g, ' ').trim() || 'image';
  return src.startsWith('https://') ? `![${alt}](${src})` : `*[${alt}]*`;
}

/**
 * ChatGPT draws code blocks as an editor made of plain blocks, so spaces and blank lines would be
 * lost as if it were text. Swaps each one for a normal <pre>. The page also carries the full code
 * in an attribute, which has the lines the editor has not drawn; a selection must not use it,
 * because it may cover only some of the lines.
 */
function plainCodeBlocks(clone: Element, whole: boolean) {
  for (const block of clone.querySelectorAll('[data-markdown-copy="code-block"]')) {
    if (block.closest('pre') || block.querySelector('pre')) continue;
    const holder = block.closest('[data-chatgpt-copy-code]') ?? block;
    const full = whole ? holder.getAttribute('data-chatgpt-copy-code') : null;
    const code = clone.ownerDocument.createElement('code');
    code.textContent = full ?? codeText(block.querySelector('.cm-content') ?? block);
    const language = block.getAttribute('data-language') ?? '';
    if (/^[\w+-]{1,20}$/.test(language)) code.className = `language-${language}`;
    const pre = clone.ownerDocument.createElement('pre');
    pre.append(code);
    block.replaceWith(pre);
  }
}

/** Converts a message element to Markdown without changing the page. */
export function elementToMarkdown(element: Element): string {
  return richMarkdown(element, element.ownerDocument.URL);
}

export function richMarkdown(element: Element, base: string, clean?: (clone: Element) => void, whole = true): string {
  const inert = element.ownerDocument.implementation.createHTMLDocument('');
  const clone = inert.importNode(element, true) as Element;
  const originals = element.querySelectorAll('img');
  clone.querySelectorAll('img').forEach((img, i) => {
    img.setAttribute('src', pictureKey(originals[i]!, base));
  });
  // ChatGPT shows the site icon of each source next to its name. It is not part of the answer.
  clone.querySelectorAll('[data-d-component="favicon"], img[src^="https://www.google.com/s2/favicons"]').forEach((icon) => icon.remove());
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
  plainCodeBlocks(clone, whole);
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
  const md = richMarkdown(container, document.URL, undefined, false);
  return md || selection.toString().trim() || null;
}

export function turnMarkdown(el: Element, base: string, user: boolean) {
  if (user && !el.querySelector('a,img,pre,code,ul,ol,strong,em,table')) return plainText(el);
  return richMarkdown(el, base);
}
