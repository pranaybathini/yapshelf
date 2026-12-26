export interface Box {
  /** The middle. */
  x: number;
  y: number;
  width: number;
  height: number;
}

const ROUNDS = 40;

/**
 * Dots on a map can touch, boxes with text cannot. Gives every box a place near where its dot was, relative to the
 * others, with at least `gap` between any two. The same boxes always give the same places.
 */
export function spread(boxes: readonly Box[], gap: number): { x: number; y: number }[] {
  if (!boxes.length) return [];
  const range = (values: number[]) => Math.max(1, values.reduce((a, b) => Math.max(a, b)) - values.reduce((a, b) => Math.min(a, b)));
  const area = boxes.reduce((sum, b) => sum + (b.width + gap) * (b.height + gap), 0);
  const scale = Math.sqrt((area * 2.4) / (range(boxes.map((b) => b.x)) * range(boxes.map((b) => b.y))));
  // Boxes are wide, so there is more room to win sideways. Dots on one spot get a direction to go in.
  const at = boxes.map((b, i) => ({ x: b.x * scale * 1.3 + Math.cos(i * 2.4) * 0.5, y: (b.y * scale) / 1.3 + Math.sin(i * 2.4) * 0.5 }));
  const wide = Math.max(...boxes.map((b) => b.width)) + gap;
  const high = Math.max(...boxes.map((b) => b.height)) + gap;

  /** Pushes boxes that touch away from each other. True when there were none. */
  const push = (): boolean => {
    const cells = new Map<string, number[]>();
    at.forEach((p, i) => {
      const key = `${Math.floor(p.x / wide)} ${Math.floor(p.y / high)}`;
      const cell = cells.get(key);
      if (cell) cell.push(i);
      else cells.set(key, [i]);
    });
    let clear = true;
    at.forEach((p, i) => {
      const [column, row] = [Math.floor(p.x / wide), Math.floor(p.y / high)];
      for (let c = column - 1; c <= column + 1; c++) {
        for (let r = row - 1; r <= row + 1; r++) {
          for (const j of cells.get(`${c} ${r}`) ?? []) {
            if (j <= i) continue;
            const q = at[j]!;
            const [dx, dy] = [q.x - p.x, q.y - p.y];
            const overX = (boxes[i]!.width + boxes[j]!.width) / 2 + gap - Math.abs(dx);
            const overY = (boxes[i]!.height + boxes[j]!.height) / 2 + gap - Math.abs(dy);
            if (overX <= 0.01 || overY <= 0.01) continue;
            clear = false;
            if (overX < overY) {
              const move = ((dx < 0 ? -1 : 1) * overX) / 2;
              p.x -= move;
              q.x += move;
            } else {
              const move = ((dy < 0 ? -1 : 1) * overY) / 2;
              p.y -= move;
              q.y += move;
            }
          }
        }
      }
    });
    return clear;
  };
  // A crowd that cannot get apart by pushing gets more room, and with enough room there is no crowd.
  for (;;) {
    for (let round = 0; round < ROUNDS; round++) if (push()) return at;
    for (const p of at) {
      p.x *= 1.12;
      p.y *= 1.12;
    }
  }
}
