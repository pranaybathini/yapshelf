import type { Place } from './forces';
import type { Size } from './view';

const LINE = 17;

export const shorten = (text: string, most: number) => (text.length > most ? text.slice(0, most - 1).trimEnd() + '…' : text);

/** As much of the text as fits in a width. */
export function shortenTo(text: string, width: number, measure: (text: string) => number): string {
  if (measure(text) <= width) return text;
  let [fits, tooLong] = [1, text.length];
  while (tooLong - fits > 1) {
    const middle = (fits + tooLong) >> 1;
    if (measure(shorten(text, middle)) <= width) fits = middle;
    else tooLong = middle;
  }
  return shorten(text, fits);
}

export interface Wanted {
  id: string;
  /** The middle of the dot, on the stage. */
  x: number;
  y: number;
  width: number;
  /** Space between the middle of the dot and the words. */
  gap: number;
}

export interface Placed {
  id: string;
  left: number;
  y: number;
}

/**
 * Finds a place for each name, in order of importance: beside its dot, or under or above it when that keeps it off
 * other dots and off the lines (given as points along them). A name that would cover another one is left out.
 */
export function placeNames(names: readonly Wanted[], dots: readonly (Place & { id: string; r: number })[], stage: Size, lines: readonly Place[] = []): Placed[] {
  const placed: (Placed & { right: number })[] = [];
  for (const { id, x, y, width, gap } of names) {
    if (y < 0 || y > stage.height || x < -width || x > stage.width + width) continue;
    const middle = Math.max(3, Math.min(stage.width - width - 3, x - width / 2));
    const options = [{ left: x + gap, y }, { left: x - gap - width, y }, { left: middle, y: y + gap + 4 }, { left: middle, y: y - gap - 4 }];
    const inside = options.filter(({ left }) => left >= 0 && left + width <= stage.width);
    const free = (inside.length ? inside : options.slice(0, 1)).filter(
      (at) => !placed.some((box) => at.left < box.right && at.left + width > box.left && Math.abs(at.y - box.y) < LINE),
    );
    const clear = free.filter(
      (at) => !dots.some((d) => d.id !== id && d.x + d.r > at.left && d.x - d.r < at.left + width && Math.abs(d.y - at.y) < d.r + LINE / 2),
    );
    const crossings = (at: { left: number; y: number }) =>
      lines.filter((p) => p.x > at.left - 3 && p.x < at.left + width + 3 && Math.abs(p.y - at.y) < LINE / 2).length;
    const [best] = (clear.length ? clear : free).map((at) => ({ at, count: crossings(at) })).sort((a, b) => a.count - b.count);
    if (best) placed.push({ id, ...best.at, right: best.at.left + width });
  }
  return placed.map(({ id, left, y }) => ({ id, left, y }));
}

/** Things on the stage by their height, so that a name only has to look at what is near. */
function rowsOf<T extends { top: number; bottom: number }>() {
  const HEIGHT = 40;
  const rows = new Map<number, T[]>();
  const each = (top: number, bottom: number, run: (row: number) => void) => {
    for (let row = Math.floor(top / HEIGHT); row <= Math.floor(bottom / HEIGHT); row++) run(row);
  };
  return {
    add: (thing: T) => each(thing.top, thing.bottom, (row) => void (rows.get(row)?.push(thing) ?? rows.set(row, [thing]))),
    some(top: number, bottom: number, test: (thing: T) => boolean) {
      let found = false;
      each(top, bottom, (row) => (found ||= !!rows.get(row)?.some((t) => t.top < bottom && t.bottom > top && test(t))));
      return found;
    },
  };
}

/** Names under, beside or above their dots, the most important first. One that would cover a dot, a name or the edge is left out. */
export function namesInTheClear(names: readonly Wanted[], dots: readonly (Place & { r: number })[], stage: Size, taken: readonly { left: number; right: number; y: number }[] = []): Placed[] {
  const things = rowsOf<{ left: number; right: number; top: number; bottom: number }>();
  for (const { x, y, r } of dots) things.add({ left: x - r - 2, right: x + r + 2, top: y - r, bottom: y + r });
  const box = (left: number, y: number, width: number) => ({ left, right: left + width, top: y - LINE / 2, bottom: y + LINE / 2 });
  for (const { left, right, y } of taken) things.add(box(left - 6, y, right - left + 12));
  const placed: Placed[] = [];
  for (const { id, x, y, width, gap } of names) {
    const options = [{ left: x - width / 2, y: y + gap }, { left: x + gap, y }, { left: x - gap - width, y }, { left: x - width / 2, y: y - gap }];
    const at = options.find(({ left, y }) => {
      const name = box(left, y, width);
      return left > 6 && name.right < stage.width - 6 && name.top > 4 && name.bottom < stage.height - 4 && !things.some(name.top, name.bottom, (t) => t.left < name.right && t.right > left);
    });
    if (!at) continue;
    placed.push({ id, ...at });
    things.add(box(at.left - 5, at.y, width + 10));
  }
  return placed;
}
