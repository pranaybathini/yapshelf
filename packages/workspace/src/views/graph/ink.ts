import type { Mark } from '@yapshelf/core/drawing';
import type { Place } from './forces';
import { insidePolygon } from './shapes';
import type { Size } from './view';

export type InkKind = 'pen' | 'line' | 'arrow' | 'box' | 'diamond' | 'round' | 'text';

/** One thing on the drawing board. */
export interface Ink {
  id: number;
  kind: InkKind;
  /** The line that was drawn, or the two corners or ends that something was dragged between. */
  points: Place[];
  width: number;
  filled: boolean;
  text?: string;
}

/** The height of a line of text, as a part of the size of its letters. */
export const LINE = 1.2;
export const INK_WEIGHT = 800;
/** Nothing gets smaller than this, or you could not pick it up again. */
const SMALLEST = 12;

export function boxOf({ points }: Pick<Ink, 'points'>) {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const p of points) {
    left = Math.min(left, p.x);
    right = Math.max(right, p.x);
    top = Math.min(top, p.y);
    bottom = Math.max(bottom, p.y);
  }
  return { left, right, top, bottom };
}

export const isClosed = ({ kind, filled }: Ink) => kind === 'box' || kind === 'diamond' || kind === 'round' || (kind === 'pen' && filled);

/** The lines that make up anything but text. */
export function linesOf(ink: Ink): Place[][] {
  const { kind, points } = ink;
  if (kind === 'text') return [];
  if (kind === 'pen') return [points.length > 1 ? points : [points[0]!, points[0]!]];
  const [from, to] = [points[0]!, points.at(-1)!];
  if (kind === 'line') return [[from, to]];
  if (kind === 'arrow') {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const head = Math.min(length * 0.45, 16 + ink.width * 2.4);
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const barb = (turn: number) => ({ x: to.x - Math.cos(angle + turn) * head, y: to.y - Math.sin(angle + turn) * head });
    return [[from, to], [barb(0.52), to, barb(-0.52)]];
  }
  const { left, right, top, bottom } = boxOf(ink);
  const [x, y] = [(left + right) / 2, (top + bottom) / 2];
  if (kind === 'box') return [[{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }]];
  if (kind === 'diamond') return [[{ x, y: top }, { x: right, y }, { x, y: bottom }, { x: left, y }]];
  return [Array.from({ length: 72 }, (_, i) => ({ x: x + (Math.cos((i / 72) * Math.PI * 2) * (right - left)) / 2, y: y + (Math.sin((i / 72) * Math.PI * 2) * (bottom - top)) / 2 }))];
}

const ends = (line: readonly Place[], closed: boolean) =>
  (closed ? [...line, line[0]!] : line).slice(1).flatMap((to, i) => [line[i]!.x, line[i]!.y, to.x, to.y]);

function fromLine(p: Place, [ax, ay, bx, by]: number[]): number {
  const [dx, dy] = [bx! - ax!, by! - ay!];
  const t = Math.max(0, Math.min(1, ((p.x - ax!) * dx + (p.y - ay!) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - ax! - dx * t, p.y - ay! - dy * t);
}

/** Whether a point is on something, or almost. */
export function touches(ink: Ink, p: Place, slack = 8): boolean {
  if (ink.kind === 'text') {
    const { left, right, top, bottom } = boxOf(ink);
    return p.x > left && p.x < right && p.y > top && p.y < bottom;
  }
  return linesOf(ink).some((line) => {
    if (ink.filled && isClosed(ink) && insidePolygon(line, p.x, p.y)) return true;
    const parts = ends(line, isClosed(ink));
    for (let i = 0; i < parts.length; i += 4) if (fromLine(p, parts.slice(i, i + 4)) <= ink.width / 2 + slack) return true;
    return false;
  });
}

export const moved = (ink: Ink, dx: number, dy: number): Ink => ({ ...ink, points: ink.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) });

const scaled = (ink: Ink, k: number, from: Place, to = from): Ink => ({ ...ink, points: ink.points.map((p) => ({ x: to.x + (p.x - from.x) * k, y: to.y + (p.y - from.y) * k })) });

/** Pulls the lower right corner to a place. The upper left corner stays, and so do the proportions. */
export function resized(ink: Ink, corner: Place): Ink {
  const { left, right, top, bottom } = boxOf(ink);
  const [width, height] = [right - left, bottom - top];
  const k = ((corner.x - left) * width + (corner.y - top) * height) / (width * width + height * height || 1);
  return scaled(ink, Math.max(SMALLEST / Math.max(width, height, 1), k), { x: left, y: top });
}

/** Where the second corner goes with Shift held: equal sides for a shape, and an even angle for a line. */
export function straightened(kind: InkKind, from: Place, to: Place): Place {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  if (kind === 'line' || kind === 'arrow') {
    const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
    const length = Math.hypot(dx, dy);
    return { x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length };
  }
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return { x: from.x + Math.sign(dx || 1) * side, y: from.y + Math.sign(dy || 1) * side };
}

/** Everything a little smaller when the window became too small for it. */
export function fitted(items: Ink[], { width, height }: Size): Ink[] {
  const inside = items.filter((ink) => ink.points.length);
  if (!inside.length) return items;
  const box = boxOf({ points: inside.flatMap((ink) => ink.points) });
  if (box.left >= 0 && box.top >= 0 && box.right <= width && box.bottom <= height) return items;
  const edge = Math.min(40, width * 0.06);
  const k = Math.min(1, (width - edge * 2) / Math.max(1, box.right - box.left), (height - edge * 2) / Math.max(1, box.bottom - box.top));
  const from = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
  return items.map((ink) => ({ ...scaled(ink, k, from, { x: width / 2, y: height / 2 }), width: ink.width * k }));
}

/** The ink as the shapes that a picture is made of. Who paints them chooses the colour. */
export function inkMarks(items: readonly Ink[], color = '#000000'): Mark[] {
  return items.flatMap((ink): Mark[] => {
    if (ink.kind === 'text') {
      const { left, top, bottom } = boxOf(ink);
      return [{ kind: 'text', x: left, y: (top + bottom) / 2, text: ink.text ?? '', size: (bottom - top) / LINE, weight: INK_WEIGHT, color }];
    }
    const closed = isClosed(ink);
    return linesOf(ink).map((line): Mark =>
      closed && ink.filled ? { kind: 'area', corners: line, color, edge: ink.width / 2 } : { kind: 'lines', ends: ends(line, closed), color, width: ink.width },
    );
  });
}
