/** The net behind the first screen of the home page: slow points in some depth, joined to the ones near them. */

export interface Point {
  /** Across and down, as a part of the ground. */
  x: number;
  y: number;
  /** 0 is in front, 1 is at the back. */
  depth: number;
  /** Where in its slow circle the point is. */
  turn: number;
}

export interface Dot {
  /** In pixels. */
  x: number;
  y: number;
  depth: number;
}

export interface Thread {
  a: number;
  b: number;
  /** From just above 0 for the longest thread to 1. */
  strength: number;
}

/** The net moves for this long after it was last touched, so it never moves beside the words for good. */
export const REST_AFTER = 4800;
const STEADY = 2800;
/** Two points further apart than this in depth do not belong together, however near they look. */
const DEEP = 0.45;

const part = (n: number) => n - Math.floor(n);
/** Looks like chance, but gives the same number for the same `n`. */
const chance = (n: number) => part(Math.sin(n * 127.1 + 11.7) * 43758.5453);

/** Spread evenly but not in rows, and the same on every visit. */
export function scatter(count: number): Point[] {
  const loose = 0.9 / Math.sqrt(Math.max(1, count));
  return Array.from({ length: count }, (_, i) => ({
    x: part(0.5 + i * 0.7548776662 + (chance(i) - 0.5) * loose),
    y: part(0.5 + i * 0.5698402911 + (chance(i + 0.5) - 0.5) * loose),
    depth: part(0.21 + i * 0.6180339887),
    turn: part(i * 0.3819660113) * Math.PI * 2,
  }));
}

/** Where the points are on a ground of this size. Points in front move more, by themselves and with the pointer. */
export function place(points: Point[], width: number, height: number, time: number, look: { x: number; y: number }): Dot[] {
  return points.map((p) => {
    const front = 1 - p.depth * 0.7;
    return {
      x: (p.x * 1.1 - 0.05) * width + (Math.cos(time * 0.00042 + p.turn) * 26 - look.x * 34) * front,
      y: (p.y * 1.1 - 0.05) * height + (Math.sin(time * 0.00055 + p.turn * 2) * 22 - look.y * 22) * front,
      depth: p.depth,
    };
  });
}

/** Every pair of dots that are less than `reach` pixels apart. */
export function threads(dots: Dot[], reach: number): Thread[] {
  const joined: Thread[] = [];
  dots.forEach((one, a) => {
    for (let b = a + 1; b < dots.length; b++) {
      const other = dots[b]!;
      const behind = Math.abs(one.depth - other.depth);
      if (behind > DEEP) continue;
      const far = Math.hypot(one.x - other.x, one.y - other.y) / reach;
      if (far < 1) joined.push({ a, b, strength: 1 - far });
    }
  });
  return joined;
}

/** How fast the net moves, `since` milliseconds after it was touched: 1 at first, then slower until it rests at 0. */
export function pace(since: number): number {
  const left = Math.min(1, Math.max(0, (REST_AFTER - since) / (REST_AFTER - STEADY)));
  return left * left * (3 - 2 * left);
}
