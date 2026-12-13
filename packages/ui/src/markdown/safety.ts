import type { MdastNode } from './hast';

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

/**
 * Keeps only http(s) and mailto links. Everything else (javascript:, data:, vbscript:,
 * file:, relative paths that would resolve against the extension) becomes an empty string,
 * and the link is rendered as plain text.
 */
export function safeUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    return SAFE_PROTOCOLS.has(u.protocol) ? u.toString() : '';
  } catch {
    return '';
  }
}

/**
 * remark plugin: raw HTML in a transcript is shown as literal text, never parsed. Chats
 * often talk about HTML (`<div>`, `<script>`), so dropping it would lose content, and
 * rendering it would be unsafe.
 */
export function remarkHtmlAsText() {
  return (tree: MdastNode) => {
    const walk = (node: MdastNode) => {
      if (!node.children) return;
      for (const child of node.children) {
        if (child.type === 'html') child.type = 'text';
        else walk(child);
      }
    };
    walk(tree);
  };
}
