import { isParent, textOf, type HastElement, type HastNode } from './hast';

const isElement = (node: HastNode, tagName: string): node is HastElement => node.type === 'element' && node.tagName === tagName;
const isList = (node: HastNode) => isElement(node, 'ul') || isElement(node, 'ol');

function boxIn(node: HastNode): HastElement | undefined {
  if (isElement(node, 'input')) return node;
  if (!isParent(node) || isList(node)) return undefined;
  for (const child of node.children) {
    const found = boxIn(child);
    if (found) return found;
  }
  return undefined;
}

/** Names each to-do box after its text, and numbers the boxes from top to bottom. */
export function rehypeTasks() {
  return (tree: HastNode) => {
    let count = 0;
    const visit = (node: HastNode) => {
      const box = isElement(node, 'li') ? boxIn(node) : undefined;
      if (box) {
        const words = (node as HastElement).children.filter((child) => !isList(child)).map(textOf);
        box.properties.ariaLabel = words.join(' ').replace(/\s+/g, ' ').trim() || 'To-do';
        box.properties.dataTask = count++;
      }
      if (isParent(node)) node.children.forEach(visit);
    };
    visit(tree);
  };
}
