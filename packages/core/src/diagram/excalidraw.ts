import { placeBoxes, TEXT_COLOUR, type PlacedBox } from './boxes';
import type { Diagram } from './types';

const FONT_SIZE = 14;
const SPACING = 1.25;
/** Nunito, the plain font of Excalidraw. */
const FONT = 6;

/** Text in a box or on a line, with its middle at `x` and `y`. */
function textIn(containerId: string, seed: number, x: number, y: number, width: number, lines: string[], label: string) {
  const height = lines.length * FONT_SIZE * SPACING;
  return {
    ...element(`${containerId}t`, seed, x - width / 2, y - height / 2, width, height),
    type: 'text',
    text: lines.join('\n'),
    originalText: label,
    fontSize: FONT_SIZE,
    fontFamily: FONT,
    lineHeight: SPACING,
    textAlign: 'center',
    verticalAlign: 'middle',
    containerId,
    autoResize: true,
  };
}

/** What every element of a board needs. The seed decides how a line wobbles, so it is the same every time. */
function element(id: string, seed: number, x: number, y: number, width: number, height: number) {
  return {
    id,
    x,
    y,
    width,
    height,
    angle: 0,
    strokeColor: TEXT_COLOUR,
    backgroundColor: 'transparent',
    fillStyle: 'solid',
    strokeWidth: 1,
    strokeStyle: 'solid',
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null as { type: number } | null,
    seed,
    version: 1,
    versionNonce: seed,
    isDeleted: false,
    boundElements: [] as { id: string; type: 'text' | 'arrow' }[],
    updated: 1,
    link: null,
    locked: false,
  };
}

/** Where the line from the middle of a box to another one leaves the box. */
function edgeOf(box: PlacedBox, towards: PlacedBox): { x: number; y: number } {
  const middle = (b: PlacedBox) => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 });
  const [from, to] = [middle(box), middle(towards)];
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const part = Math.min(box.width / 2 / Math.max(1, Math.abs(dx)), box.height / 2 / Math.max(1, Math.abs(dy)));
  return { x: from.x + dx * part, y: from.y + dy * part };
}

export function renderExcalidraw(diagram: Diagram): string {
  const { boxes, lines } = placeBoxes(diagram);
  const rectangles = new Map(
    boxes.map((b, i) => [
      b.id,
      {
        ...element(b.id, i + 1, b.left, b.top, b.width, b.height),
        type: 'rectangle',
        strokeColor: b.stroke,
        backgroundColor: b.fill,
        roundness: b.node.kind === 'project' ? null : { type: 3 },
        boundElements: [{ id: `${b.id}t`, type: 'text' }] as { id: string; type: 'text' | 'arrow' }[],
      },
    ]),
  );
  const texts = boxes.map((b, i) => textIn(b.id, i + 100_001, b.left + b.width / 2, b.top + b.height / 2, b.width - 10, b.lines, b.label));
  const arrows = lines.flatMap(({ id, link, from, to, colour, width }, i) => {
    const [start, end] = [edgeOf(from, to), edgeOf(to, from)];
    for (const box of [from, to]) rectangles.get(box.id)!.boundElements.push({ id, type: 'arrow' });
    const arrow = {
      ...element(id, i + 200_001, start.x, start.y, Math.abs(end.x - start.x), Math.abs(end.y - start.y)),
      type: 'arrow',
      strokeColor: colour,
      strokeWidth: width,
      boundElements: link.label ? [{ id: `${id}t`, type: 'text' }] : [],
      points: [[0, 0], [end.x - start.x, end.y - start.y]],
      lastCommittedPoint: null,
      startBinding: { elementId: from.id, focus: 0, gap: 1 },
      endBinding: { elementId: to.id, focus: 0, gap: 1 },
      startArrowhead: null,
      endArrowhead: null,
      elbowed: false,
    };
    if (!link.label) return [arrow];
    return [arrow, textIn(id, i + 300_001, (start.x + end.x) / 2, (start.y + end.y) / 2, link.label.length * FONT_SIZE * 0.55, [link.label], link.label)];
  });
  return JSON.stringify({
    type: 'excalidraw',
    version: 2,
    source: 'YapShelf',
    elements: [...arrows, ...[...rectangles.values()].flatMap((r, i) => [r, texts[i]!])],
    appState: { viewBackgroundColor: '#ffffff', gridSize: null },
    files: {},
  });
}
