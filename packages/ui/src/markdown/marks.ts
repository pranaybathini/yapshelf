import { isParent, type HastElement, type HastNode, type HastParent, type HastText } from './hast';

export interface MarkSpec {
  id: string;
  /** Text to find, as the reader shows it (rendered text, not Markdown source). */
  quote: string;
  /** Colour/tone class suffix, e.g. a knowledge type. */
  tone: string;
  /** Accessible description of the mark, e.g. "Decision highlight". */
  label?: string;
}

interface TextRef {
  node: HastText;
  parent: HastParent;
  start: number;
}

/** Collapses whitespace and lowercases, remembering where each output char came from. */
export function foldWithMap(text: string): { folded: string; map: number[] } {
  let folded = '';
  const map: number[] = [];
  let inSpace = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (/\s/.test(ch)) {
      if (!inSpace && folded.length > 0) {
        folded += ' ';
        map.push(i);
      }
      inSpace = true;
      continue;
    }
    inSpace = false;
    const lower = ch.toLowerCase();
    for (let k = 0; k < lower.length; k++) {
      folded += lower[k];
      map.push(i);
    }
  }
  return { folded, map };
}

function foldQuote(quote: string): string {
  return foldWithMap(quote.trim()).folded.trimEnd();
}

function collectText(root: HastNode): { refs: TextRef[]; full: string } {
  const refs: TextRef[] = [];
  let full = '';
  const walk = (node: HastNode) => {
    if (!isParent(node)) return;
    for (const child of node.children) {
      if (child.type === 'text') {
        refs.push({ node: child, parent: node, start: full.length });
        full += child.value;
      } else {
        walk(child);
      }
    }
  };
  walk(root);
  return { refs, full };
}

function markElement(spec: MarkSpec, text: string, first: boolean): HastElement {
  const properties: Record<string, unknown> = {
    className: ['ys-mark', `ys-mark--${spec.tone}`],
    dataMarkId: spec.id,
  };
  if (first) {
    properties.tabIndex = 0;
    properties.role = 'button';
    properties.ariaLabel = `${spec.label ?? 'Highlight'}: ${text.slice(0, 80)}`;
  }
  return { type: 'element', tagName: 'mark', properties, children: [{ type: 'text', value: text }] };
}

/**
 * Wraps each quote's first occurrence in `<mark>` elements, even when the quote crosses
 * formatting (bold, links, code). Matching ignores case and whitespace differences.
 * Returns the ids of the marks that were placed; the rest could not be found.
 */
export function applyMarks(tree: HastNode, marks: readonly MarkSpec[]): Set<string> {
  const placed = new Set<string>();
  for (const spec of marks) {
    const needle = foldQuote(spec.quote);
    if (!needle) continue;
    const { refs, full } = collectText(tree);
    const { folded, map } = foldWithMap(full);
    const at = folded.indexOf(needle);
    if (at === -1) continue;
    const start = map[at]!;
    const end = map[at + needle.length - 1]! + 1;
    const hits = refs.filter((r) => r.start < end && r.start + r.node.value.length > start);
    // Replace from the last hit backwards so sibling indices stay valid.
    hits.reverse().forEach((ref, idxFromEnd) => {
      const value = ref.node.value;
      const from = Math.max(0, start - ref.start);
      const to = Math.min(value.length, end - ref.start);
      const pieces: HastNode[] = [];
      if (from > 0) pieces.push({ type: 'text', value: value.slice(0, from) });
      pieces.push(markElement(spec, value.slice(from, to), idxFromEnd === hits.length - 1));
      if (to < value.length) pieces.push({ type: 'text', value: value.slice(to) });
      const i = ref.parent.children.indexOf(ref.node);
      if (i !== -1) ref.parent.children.splice(i, 1, ...pieces);
    });
    placed.add(spec.id);
  }
  return placed;
}

/** rehype plugin form of applyMarks. `report` receives the ids that were placed. */
export function rehypeMarks(options: { marks: readonly MarkSpec[]; report?: (placed: Set<string>) => void }) {
  return (tree: HastNode) => {
    const placed = applyMarks(tree, options.marks);
    options.report?.(placed);
  };
}
