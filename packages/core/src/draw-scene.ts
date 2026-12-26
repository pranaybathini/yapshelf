/**
 * Draws boxes and arrows as an Excalidraw scene, the way the board keeps one. It is used for the sample
 * diagrams and for the ones an AI app draws. Boxes without a place are put in order along the arrows.
 */

const FILL = { white: '#ffffff', blue: '#a5d8ff', yellow: '#ffec99', green: '#b2f2bb', red: '#ffc9c9', violet: '#d0bfff' } as const;
export const BOX_COLOURS = ['white', 'blue', 'yellow', 'green', 'red', 'violet'] as const satisfies readonly (keyof typeof FILL)[];
export const BOX_SHAPES = ['rectangle', 'ellipse', 'diamond'] as const;

const FONT_SIZE = 20;
const LINE_HEIGHT = 1.25;
/** Excalifont, the handwriting of the board. A letter is about this wide. */
const FONT = 5;
const LETTER = 0.5;
const PADDING = 24;
const HEIGHT = 74;
const GAP = 6;
/** Letters on a line before the words go on below. */
const LINE = 24;
/** Room between boxes along the arrows, with space for the words on one, and across them. */
const APART = { along: 130, across: 46 } as const;

export interface DrawnBox {
  id: string;
  text: string;
  colour?: keyof typeof FILL;
  shape?: (typeof BOX_SHAPES)[number];
  /** The left top corner. All boxes have one, or they are placed for you. */
  x?: number;
  y?: number;
  /** An address in the library, such as yapshelf://conversations/…, or a web address. */
  link?: string;
}

export interface Drawing {
  boxes: DrawnBox[];
  arrows: { from: string; to: string; label?: string }[];
  /** The way the arrows go when the boxes have no place of their own. */
  direction?: 'right' | 'down';
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function linesOf(text: string): string[] {
  const lines: string[] = [];
  for (const word of text.replace(/\s+/g, ' ').trim().split(' ')) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= LINE) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

const widthOf = (lines: string[]) => Math.round(Math.max(...lines.map((l) => l.length)) * FONT_SIZE * LETTER);

function sizeOf({ text, shape }: DrawnBox): Pick<Rect, 'width' | 'height'> {
  const lines = linesOf(text);
  const roomy = shape === 'diamond' || shape === 'ellipse' ? 1.7 : 1;
  const height = HEIGHT + (lines.length - 1) * FONT_SIZE * LINE_HEIGHT;
  return { width: Math.round(Math.max(130, (widthOf(lines) + 2 * PADDING) * roomy)), height: shape === 'diamond' ? height * 1.6 : height };
}

/** How many arrows lead to each box, at most. An arrow that closes a circle is left out of the count. */
function stepsOf({ boxes, arrows }: Drawing): Map<string, number> {
  const next = new Map(boxes.map((b) => [b.id, [] as string[]]));
  for (const { from, to } of arrows) if (from !== to) next.get(from)?.push(to);
  const steps = new Map<string, number>();
  const order: string[] = [];
  const state = new Map<string, 'open' | 'done'>();
  const forward = new Map(boxes.map((b) => [b.id, [] as string[]]));
  for (const { id: start } of boxes) {
    if (state.has(start)) continue;
    const path: { id: string; at: number }[] = [{ id: start, at: 0 }];
    state.set(start, 'open');
    while (path.length) {
      const here = path.at(-1)!;
      const to = next.get(here.id)![here.at++];
      if (to === undefined) {
        state.set(here.id, 'done');
        order.push(here.id);
        path.pop();
      } else if (state.get(to) !== 'open') {
        forward.get(here.id)!.push(to);
        if (!state.has(to)) {
          state.set(to, 'open');
          path.push({ id: to, at: 0 });
        }
      }
    }
  }
  for (const id of order.reverse()) {
    const step = steps.get(id) ?? 0;
    steps.set(id, step);
    for (const to of forward.get(id)!) steps.set(to, Math.max(steps.get(to) ?? 0, step + 1));
  }
  return steps;
}

/** A place for every box. Boxes that are as many arrows from the start stand in one row, near the ones that lead to them. */
function place(drawing: Drawing): Map<string, Rect> {
  const { boxes, arrows, direction = 'right' } = drawing;
  const sizes = new Map(boxes.map((b) => [b.id, sizeOf(b)]));
  if (boxes.every((b) => b.x !== undefined && b.y !== undefined)) return new Map(boxes.map((b) => [b.id, { x: b.x!, y: b.y!, ...sizes.get(b.id)! }]));

  const steps = stepsOf(drawing);
  const joined = new Set(arrows.flatMap((a) => [a.from, a.to]));
  const rows: string[][] = [];
  for (const { id } of boxes) if (joined.has(id)) (rows[steps.get(id)!] ??= []).push(id);
  // A box follows the ones that point at it, so fewer arrows cross.
  rows.forEach((row, i) => {
    if (i === 0) return;
    const before = rows[i - 1]!;
    const pull = new Map(
      row.map((id, at) => {
        const from = arrows.filter((a) => a.to === id && before.includes(a.from)).map((a) => (before.indexOf(a.from) + 0.5) / before.length);
        return [id, from.length ? from.reduce((a, b) => a + b, 0) / from.length : (at + 0.5) / row.length];
      }),
    );
    row.sort((a, b) => pull.get(a)! - pull.get(b)!);
  });
  // Boxes without an arrow come after the rest, a few in each row.
  const loose = boxes.filter((b) => !joined.has(b.id)).map((b) => b.id);
  const wide = Math.max(3, ...rows.map((r) => r.length));
  for (let i = 0; i < loose.length; i += wide) rows.push(loose.slice(i, i + wide));

  const down = direction === 'down';
  const long = (id: string) => sizes.get(id)![down ? 'height' : 'width'];
  const broad = (id: string) => sizes.get(id)![down ? 'width' : 'height'];
  const breadth = (row: string[]) => row.reduce((sum, id) => sum + broad(id), 0) + (row.length - 1) * APART.across;
  const most = Math.max(...rows.map(breadth));
  const places = new Map<string, Rect>();
  let along = 0;
  for (const row of rows) {
    let across = (most - breadth(row)) / 2;
    for (const id of row) {
      const [a, b] = [Math.round(along), Math.round(across)];
      places.set(id, { x: down ? b : a, y: down ? a : b, ...sizes.get(id)! });
      across += broad(id) + APART.across;
    }
    along += Math.max(...row.map(long)) + APART.along;
  }
  return places;
}

function element(id: string, seed: number, { x, y, width, height }: Rect) {
  return {
    id,
    x,
    y,
    width,
    height,
    angle: 0,
    strokeColor: '#1e1e1e',
    backgroundColor: 'transparent',
    fillStyle: 'solid',
    strokeWidth: 2,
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
    link: null as string | null,
    locked: false,
  };
}

function words(containerId: string, seed: number, middle: { x: number; y: number }, text: string) {
  const lines = linesOf(text);
  const [width, height] = [widthOf(lines), lines.length * FONT_SIZE * LINE_HEIGHT];
  return {
    ...element(`${containerId}-text`, seed, { x: middle.x - width / 2, y: middle.y - height / 2, width, height }),
    type: 'text',
    text: lines.join('\n'),
    originalText: text,
    fontSize: FONT_SIZE,
    fontFamily: FONT,
    lineHeight: LINE_HEIGHT,
    textAlign: 'center',
    verticalAlign: 'middle',
    containerId,
    autoResize: true,
  };
}

const middleOf = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

/** Where a line from the middle of one box to another leaves the box. */
function edge(box: Rect, towards: Rect) {
  const [from, to] = [middleOf(box), middleOf(towards)];
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const part = Math.min((box.width / 2 + GAP) / Math.max(1, Math.abs(dx)), (box.height / 2 + GAP) / Math.max(1, Math.abs(dy)));
  return { x: from.x + dx * part, y: from.y + dy * part };
}

/** `prefix` starts the id of every element, so a drawing can be told from others later. */
export function drawScene(drawing: Drawing, prefix = 'yap-'): string {
  const { boxes, arrows } = drawing;
  const places = place(drawing);
  const shapes = new Map(
    boxes.map((box, i) => {
      const id = `${prefix}box-${box.id}`;
      return [
        box.id,
        {
          ...element(id, i + 1, places.get(box.id)!),
          type: box.shape ?? 'rectangle',
          backgroundColor: FILL[box.colour ?? 'white'],
          roundness: box.shape === 'ellipse' ? null : { type: box.shape === 'diamond' ? 2 : 3 },
          boundElements: [{ id: `${id}-text`, type: 'text' }] as { id: string; type: 'text' | 'arrow' }[],
          link: box.link ?? null,
        },
      ];
    }),
  );
  const lines = arrows.flatMap(({ from, to, label }, i) => {
    const id = `${prefix}arrow-${i}`;
    const [a, b] = [shapes.get(from), shapes.get(to)];
    if (!a || !b || a === b) return [];
    const [start, end] = [edge(a, b), edge(b, a)];
    for (const shape of [a, b]) shape.boundElements.push({ id, type: 'arrow' });
    const arrow = {
      ...element(id, i + 1001, { ...start, width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) }),
      type: 'arrow',
      roundness: { type: 2 },
      boundElements: label ? [{ id: `${id}-text`, type: 'text' as const }] : [],
      points: [
        [0, 0],
        [end.x - start.x, end.y - start.y],
      ],
      lastCommittedPoint: null,
      startBinding: { elementId: a.id, focus: 0, gap: GAP },
      endBinding: { elementId: b.id, focus: 0, gap: GAP },
      startArrowhead: null,
      endArrowhead: 'arrow',
      elbowed: false,
    };
    return label ? [arrow, words(id, i + 2001, { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }, label)] : [arrow];
  });
  const drawn = [...shapes.values()].flatMap((shape, i) => [shape, words(shape.id, i + 3001, middleOf(shape), boxes[i]!.text)]);
  return JSON.stringify({ type: 'excalidraw', version: 2, source: 'yapshelf', elements: [...drawn, ...lines], appState: { viewBackgroundColor: '#ffffff', gridSize: null }, files: {} });
}
