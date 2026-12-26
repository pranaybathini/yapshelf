import { BASELINE, type Mark } from '@yapshelf/core/drawing';
import { paintMarks, textWidth } from '../export/paint';
import type { Place } from './forces';
import { INK_WEIGHT, inkMarks, LINE, type Ink } from './ink';
import { asShape, movedMark, spread, type Mask, type Shape } from './shapes';

/** Enough of the picture for the dots to spread over, however many there are. */
const PIXELS_PER_DOT = 14;
const LONGEST_SIDE = 2400;

/** Gives a number of dots their places in a drawing. Nothing when there is nothing to fill. */
export type MakeShape = (dots: number) => Shape | undefined;

/** Letters on one line, with `at` as their upper left corner. */
export const textInk = (id: number, text: string, at: Place, size: number, font: string): Ink => ({
  id,
  kind: 'text',
  points: [at, { x: at.x + textWidth(text, size, INK_WEIGHT, font), y: at.y + size * LINE }],
  width: 0,
  filled: false,
  text,
});

/** A drawing for the dots to form. It works out each number of dots only once. */
export async function drawingOf(items: readonly Ink[], font: string): Promise<MakeShape> {
  // The letters are made from this font, so it has to be there first.
  await document.fonts?.load(`${INK_WEIGHT} 100px ${font}`).catch(() => undefined);
  const marks = inkMarks(items);
  const extent = extentOf(marks, font);
  let last: { dots: number; shape: Shape | undefined } | undefined;
  return (dots) => {
    if (last?.dots !== dots) last = { dots, shape: extent && make(marks, extent, font, dots) };
    return last.shape;
  };
}

interface Extent {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The box around the marks, with the thickness of their lines. */
function extentOf(marks: readonly Mark[], font: string): Extent | undefined {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  const include = (x: number, y: number, edge = 0) => {
    left = Math.min(left, x - edge);
    right = Math.max(right, x + edge);
    top = Math.min(top, y - edge);
    bottom = Math.max(bottom, y + edge);
  };
  const ruler = document.createElement('canvas').getContext('2d');
  for (const mark of marks) {
    if (mark.kind === 'lines') for (let i = 0; i < mark.ends.length; i += 2) include(mark.ends[i]!, mark.ends[i + 1]!, mark.width / 2);
    else if (mark.kind === 'area') for (const p of mark.corners) include(p.x, p.y, mark.edge);
    else if (mark.kind === 'text' && ruler) {
      ruler.font = `${INK_WEIGHT} ${mark.size}px ${font}`;
      // The letters themselves: some start before their place, and few reach the full height.
      const letters = ruler.measureText(mark.text);
      const line = mark.y + mark.size * BASELINE;
      include(mark.x - letters.actualBoundingBoxLeft, line - letters.actualBoundingBoxAscent);
      include(mark.x + letters.actualBoundingBoxRight, line + letters.actualBoundingBoxDescent);
    }
  }
  return left < right ? { left, top, width: right - left, height: bottom - top } : undefined;
}

function make(marks: readonly Mark[], extent: Extent, font: string, dots: number): Shape | undefined {
  const longest = Math.max(extent.width, extent.height);
  let k = 900 / longest;
  let mask = picture(marks, extent, k, font);
  const inked = mask?.data ? count(mask) : 0;
  if (!mask || !inked) return;
  if (inked < dots * PIXELS_PER_DOT) {
    k = Math.min(LONGEST_SIDE / longest, k * Math.sqrt((dots * PIXELS_PER_DOT) / inked));
    mask = picture(marks, extent, k, font);
  }
  const found = mask && spread(mask, dots);
  if (!found) return;
  const points = found.points.map((p) => ({ x: extent.left + (p.x + 0.5) / k, y: extent.top + (p.y + 0.5) / k }));
  const { left, top, width, height } = extent;
  return asShape(points, found.gap / k, { marks: [...marks], corners: [{ x: left, y: top }, { x: left + width, y: top + height }] });
}

function count({ data }: Mask): number {
  let inked = 0;
  for (let i = 0; i < data.length; i++) if (data[i]! > 127) inked++;
  return inked;
}

function picture(marks: readonly Mark[], { left, top, width, height }: Extent, k: number, font: string): Mask | undefined {
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.ceil(width * k), height: Math.ceil(height * k) });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  paintMarks(ctx, marks.map((mark) => movedMark(mark, k, -left * k, -top * k)), font);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: canvas.width, height: canvas.height, data: Uint8Array.from({ length: canvas.width * canvas.height }, (_, i) => data[i * 4 + 3]!) };
}
