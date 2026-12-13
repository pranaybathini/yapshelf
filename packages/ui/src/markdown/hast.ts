/**
 * The few hast/mdast shapes the Markdown plugins touch. Declared locally so the package
 * does not depend on @types/hast directly; they match the unist spec.
 */
export interface HastText {
  type: 'text';
  value: string;
}
export interface HastElement {
  type: 'element';
  tagName: string;
  properties: Record<string, unknown>;
  children: HastNode[];
}
export interface HastOther {
  type: 'root' | 'comment' | 'doctype' | 'raw';
  value?: string;
  children?: HastNode[];
}
export type HastNode = HastText | HastElement | HastOther;
export type HastParent = { children: HastNode[] };

export function isParent(node: HastNode): node is HastNode & HastParent {
  return Array.isArray((node as { children?: unknown }).children);
}

export function textOf(node: HastNode): string {
  if (node.type === 'text') return node.value;
  return isParent(node) ? node.children.map(textOf).join('') : '';
}

export interface MdastNode {
  type: string;
  value?: string;
  children?: MdastNode[];
}
