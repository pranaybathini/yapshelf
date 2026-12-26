import { placeBoxes } from './boxes';
import type { Diagram } from './types';

/** A box on a canvas is Markdown. With the signs escaped, a title cannot load a picture or point into the vault. */
const markdownText = (text: string) => text.replace(/[\\`*_{}[\]()<>#+\-!|~$=^%:/&]/g, '\\$&');

/** JSON Canvas 1.0, the format of Obsidian Canvas. */
export function renderCanvas(diagram: Diagram): string {
  const { boxes, lines } = placeBoxes(diagram);
  return JSON.stringify(
    {
      nodes: boxes.map((b) => ({
        id: b.id,
        type: 'text',
        text: b.node.kind === 'chat' ? markdownText(b.label) : `**${markdownText(b.label)}**`,
        // Obsidian has wider margins than other programs.
        x: Math.round(b.left * 1.3),
        y: Math.round(b.top * 1.5),
        width: Math.round(b.width * 1.25),
        height: Math.round(b.height * 1.4),
        ...(b.colour && { color: b.colour }),
      })),
      edges: lines.map(({ id, link, from, to }) => ({ id, fromNode: from.id, toNode: to.id, toEnd: 'none', ...(link.label && { label: link.label }) })),
    },
    null,
    1,
  );
}
