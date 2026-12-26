/** Finding a place for every word of the cloud: from the middle outwards, never on top of another one. */

export interface Box {
  width: number;
  height: number;
}

export interface Placed {
  /** The top left corner. */
  x: number;
  y: number;
}

const CELL = 24;
/** How much wider than tall the cloud grows. Lower on a narrow page, where it can only grow down. */
const shapeOf = (width: number) => Math.max(0.6, Math.min(1.7, width / 480));

/** Places boxes in the order they are given. The same boxes always get the same places. */
export function placeWords(boxes: readonly Box[], width: number): { at: Placed[]; height: number } {
  const taken = new Map<number, { left: number; top: number; right: number; bottom: number }[]>();
  const cells = (left: number, top: number, right: number, bottom: number, visit: (key: number) => boolean) => {
    for (let row = Math.floor(top / CELL); row <= Math.floor(bottom / CELL); row++) {
      for (let column = Math.floor(left / CELL); column <= Math.floor(right / CELL); column++) if (visit(row * 4096 + column)) return true;
    }
    return false;
  };
  const isFree = (left: number, top: number, right: number, bottom: number) =>
    !cells(left, top, right, bottom, (key) => !!taken.get(key)?.some((b) => left < b.right && right > b.left && top < b.bottom && bottom > b.top));

  const shape = shapeOf(width);
  const half = width / 2;
  let [lowest, highest] = [Infinity, -Infinity];
  /** Where a box of some size found its place. Nothing as large fits before that, as places only get taken. */
  const found = new Map<string, { width: number; height: number; step: number }>();
  const middles = boxes.map((box) => {
    const w = Math.min(box.width, width);
    let from = 0;
    for (const f of found.values()) if (f.step > from && f.width <= w && f.height <= box.height) from = f.step;
    for (let step = from; ; step++) {
      // A spiral with steps of about the same length, so that no gap is jumped over.
      const angle = Math.sqrt(step) * 1.8;
      const radius = 1.6 * angle;
      const x = Math.max(w / 2 - half, Math.min(half - w / 2, Math.cos(angle) * radius * shape));
      const y = Math.sin(angle) * radius;
      const [left, right] = [x - w / 2, x + w / 2];
      const [top, bottom] = [y - box.height / 2, y + box.height / 2];
      if (!isFree(left, top, right, bottom)) continue;
      cells(left, top, right, bottom, (key) => {
        const there = taken.get(key);
        if (there) there.push({ left, top, right, bottom });
        else taken.set(key, [{ left, top, right, bottom }]);
        return false;
      });
      found.set(`${w} ${box.height}`, { width: w, height: box.height, step });
      lowest = Math.min(lowest, top);
      highest = Math.max(highest, bottom);
      return { left, top };
    }
  });
  if (!middles.length) return { at: [], height: 0 };
  return { at: middles.map(({ left, top }) => ({ x: Math.max(0, left + half), y: top - lowest })), height: Math.ceil(highest - lowest) };
}
