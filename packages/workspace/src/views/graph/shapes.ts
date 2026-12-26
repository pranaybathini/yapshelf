import type { Mark } from '@yapshelf/core/drawing';
import type { Place } from './forces';

/** Where each dot goes to form a picture. Dots next to each other in the list end up next to each other. */
export interface Shape {
  places: Place[];
  /** The space from one dot to the next. */
  gap: number;
  /** Rows and dates, when the places mean something. A picture has none. */
  chart?: Chart;
  ink?: InkUnder;
}

/** What was drawn, to show faintly under the dots. The theme decides its colour. */
export interface InkUnder {
  marks: Mark[];
  /** The upper left and lower right corner of all of it. A few dots do not reach that far. */
  corners: Place[];
}

export interface Chart {
  width: number;
  lanes: { label: string; cluster: number; top: number; bottom: number }[];
  ticks: { label: string; x: number }[];
}

export const SHAPES = [
  { id: 'sphere', name: 'Sphere' },
  { id: 'galaxy', name: 'Galaxy' },
  { id: 'heart', name: 'Heart' },
  { id: 'tree', name: 'Tree' },
  { id: 'flower', name: 'Flower' },
  { id: 'star', name: 'Star' },
  { id: 'wave', name: 'Wave' },
] as const;
export type ShapeId = (typeof SHAPES)[number]['id'];

const GAP = 26;
const SMALLEST_DRAWING = 900;
const TAU = Math.PI * 2;

interface Outline {
  /** True for a point that belongs to the shape. `y` points down. */
  inside: (x: number, y: number) => boolean;
  /** Half the width and height of the box around it. */
  width: number;
  height: number;
  /** Rows like a honeycomb, or a spiral from the middle like the seeds of a sunflower. */
  seeds?: boolean;
}

const within = (x: number, y: number, r: number) => x * x + y * y < r * r;

export function insidePolygon(corners: readonly Place[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
    const [a, b] = [corners[i]!, corners[j]!];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

const starCorners = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 0.45 : 1;
  return { x: Math.sin((i / 10) * TAU) * r, y: -Math.cos((i / 10) * TAU) * r };
});
const heartCorners = Array.from({ length: 90 }, (_, i) => {
  const t = (i / 90) * TAU;
  return { x: Math.sin(t) ** 3, y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 };
});
const crown = [[0, -0.42, 0.44], [-0.46, -0.2, 0.36], [0.46, -0.2, 0.36], [-0.25, -0.7, 0.32], [0.27, -0.68, 0.33]] as const;

const OUTLINES: Record<Exclude<ShapeId, 'sphere'>, Outline> = {
  galaxy: {
    width: 1.35,
    height: 1.35,
    seeds: true,
    inside(x, y) {
      // Seen from the side a little, as galaxies are in pictures.
      const [px, py] = [x * 0.9 + y * 0.45, (y * 0.9 - x * 0.45) * 1.55];
      const r = Math.hypot(px, py);
      if (r < 0.24) return true;
      if (r > 1.3) return false;
      const turn = Math.atan2(py, px) - 2.3 * Math.log(r / 0.2);
      const fromArm = Math.abs(((((turn % Math.PI) + Math.PI) % Math.PI) / Math.PI) * 2 - 1);
      return fromArm < 0.52 - r * 0.24;
    },
  },
  heart: { width: 1, height: 1, inside: (x, y) => insidePolygon(heartCorners, x, y) },
  tree: {
    width: 0.85,
    height: 1.05,
    inside(x, y) {
      if (crown.some(([cx, cy, r]) => within(x - cx, y - cy, r))) return true;
      return y > 0 && y < 1 && Math.abs(x) < 0.075 + Math.max(0, y - 0.72) ** 2 * 2.6;
    },
  },
  flower: {
    width: 1,
    height: 1,
    seeds: true,
    inside(x, y) {
      const r = Math.hypot(x, y);
      return r < 0.17 || (r > 0.25 && r < 0.34 + 0.66 * Math.abs(Math.cos(Math.atan2(y, x) * 3)) ** 0.7);
    },
  },
  star: { width: 1, height: 1, inside: (x, y) => insidePolygon(starCorners, x, y) },
  wave: {
    width: 1.7,
    height: 0.75,
    inside: (x, y) => [-0.42, 0, 0.42].some((row, i) => Math.abs(y - row - 0.2 * Math.sin(x * 2.9 + i * 0.75)) < 0.115 * Math.sqrt(1 - (x / 1.72) ** 2)),
  },
};

function lattice({ inside, width, height, seeds }: Outline, gap: number, shift: number): Place[] {
  const found: Place[] = [];
  if (seeds) {
    const spread = gap * 0.525;
    for (let i = 0; ; i++) {
      const r = spread * Math.sqrt(i + 0.5 + shift);
      if (r > Math.hypot(width, height)) return found;
      const p = { x: Math.cos(i * 2.399963229728653) * r, y: Math.sin(i * 2.399963229728653) * r };
      if (inside(p.x, p.y)) found.push(p);
    }
  }
  const row = gap * 0.866;
  const rows = Math.ceil(height / row) + 1;
  const columns = Math.ceil(width / gap) + 1;
  for (let j = -rows; j <= rows; j++) {
    for (let i = -columns; i <= columns; i++) {
      const p = { x: (i + (j % 2 ? 0.5 : 0)) * gap, y: (j + shift) * row };
      if (inside(p.x, p.y)) found.push(p);
    }
  }
  return found;
}

/** Spreads `n` dots evenly over an outline by looking for the spacing at which that many fit. */
function fill(outline: Outline, n: number): Shape | undefined {
  // The spacing that would fill the whole box, made smaller until there is room for all of them.
  let loose = 2.2 * Math.sqrt((outline.width * outline.height) / n);
  let tight = loose;
  let best = { points: lattice(outline, tight, 0), gap: tight };
  for (let i = 0; best.points.length < n; i++) {
    if (i === 9) return;
    loose = tight;
    tight /= 1.5;
    best = { points: lattice(outline, tight, 0), gap: tight };
  }
  while (loose - tight > tight * 0.002) {
    const middle = (tight + loose) / 2;
    const points = lattice(outline, middle, 0);
    if (points.length >= n) [tight, best] = [middle, { points, gap: middle }];
    else loose = middle;
  }
  // A slightly different spacing often fits exactly, which leaves no holes.
  for (let i = 1; i <= 40 && best.points.length > n * 1.004; i++) {
    const gap = tight * (1 + 0.012 * (i % 8) - 0.03);
    const points = lattice(outline, gap, (i % 5) / 5);
    if (points.length >= n && points.length < best.points.length) best = { points, gap };
  }
  const extra = best.points.length - n;
  const kept = best.points.filter((_, i) => !extra || Math.floor((i * extra) / best.points.length) === Math.floor(((i + 1) * extra) / best.points.length));
  return asShape(inOrder(kept.length === n ? kept : best.points.slice(0, n)), best.gap);
}

/** Along a line that folds through the plane without leaving a neighbourhood early (a Hilbert curve). */
function inOrder(points: Place[]): Place[] {
  const box = bounds(points);
  const span = Math.max(box.right - box.left, box.bottom - box.top, 1e-9);
  const along = (p: Place) => {
    let [x, y] = [Math.round(((p.x - box.left) / span) * 255), Math.round(((p.y - box.top) / span) * 255)];
    let distance = 0;
    for (let s = 128; s > 0; s >>= 1) {
      const [rx, ry] = [x & s ? 1 : 0, y & s ? 1 : 0];
      distance += s * s * ((3 * rx) ^ ry);
      if (!ry) {
        if (rx) [x, y] = [255 - x, 255 - y];
        [x, y] = [y, x];
      }
    }
    return distance;
  };
  return points.map((p) => ({ p, at: along(p) })).sort((a, b) => a.at - b.at).map(({ p }) => p);
}

function bounds(points: readonly Place[]) {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const p of points) {
    left = Math.min(left, p.x);
    right = Math.max(right, p.x);
    top = Math.min(top, p.y);
    bottom = Math.max(bottom, p.y);
  }
  return { left, right, top, bottom };
}

/** Centres a shape and gives it the usual space between dots. */
export function asShape(points: Place[], gap: number, ink?: InkUnder): Shape {
  const { left, right, top, bottom } = bounds(ink?.corners ?? points);
  // A drawing keeps its size when there are only a few dots for it.
  const k = Math.max(GAP / gap, ink ? SMALLEST_DRAWING / Math.max(right - left, bottom - top) : 0);
  const [x, y] = [(-(left + right) / 2) * k, (-(top + bottom) / 2) * k];
  const place = (p: Place) => ({ x: p.x * k + x, y: p.y * k + y });
  return { gap: gap * k, places: points.map(place), ...(ink && { ink: { marks: ink.marks.map((mark) => movedMark(mark, k, x, y)), corners: ink.corners.map(place) } }) };
}

/** How far around a sphere the dots go, as the depth of the last ones. The very edge would put them on top of each other. */
const EDGE_OF_SPHERE = 0.42;

/** The half of a sphere that faces you. The dots are spread evenly over it, so they get closer towards the edge. */
function sphere(n: number): Shape {
  const points = Array.from({ length: n }, (_, i) => {
    const depth = 1 - ((i + 0.5) / n) * (1 - EDGE_OF_SPHERE);
    const r = Math.sqrt(1 - depth * depth);
    return { x: Math.cos(i * 2.399963229728653) * r, y: Math.sin(i * 2.399963229728653) * r };
  });
  return asShape(inOrder(points), 0.8 * Math.sqrt((TAU * (1 - EDGE_OF_SPHERE)) / n));
}

export function shapePlaces(id: ShapeId, n: number): Shape {
  if (id === 'sphere') return sphere(n);
  // A few dots cannot fill an outline, so they stand in a small bunch.
  return fill(OUTLINES[id], n) ?? fill({ inside: () => true, width: 1, height: 1, seeds: true }, n)!;
}

/** A picture in shades: 0 is empty, and anything above half is part of the shape. */
export interface Mask {
  width: number;
  height: number;
  data: ArrayLike<number>;
}

/** What an even spread takes: a few rounds, in which every dot goes to the middle of the ink that is nearest to it. */
const ROUNDS = 24;

/**
 * Spreads `n` dots over a picture, also when its lines are thinner than the space between the dots. The rows that
 * fill a shape would miss such lines.
 */
export function spread({ width, height, data }: Mask, n: number): { points: Place[]; gap: number } | undefined {
  const ink: Place[] = [];
  for (let i = 0; i < width * height; i++) if (data[i]! > 127) ink.push({ x: i % width, y: Math.floor(i / width) });
  if (!ink.length || !n) return;
  // Along a folded line, so that every part of the ink gets its share of the dots.
  const folded = inOrder(ink);
  let points = Array.from({ length: n }, (_, i) => folded[Math.floor(((i + 0.5) * ink.length) / n)]!);
  const nearest = new Int32Array(ink.length);
  const cell = Math.max(1, Math.sqrt(ink.length / n));
  for (let round = 0; round <= ROUNDS; round++) {
    const find = finder(points, cell, width, height);
    const sums = points.map(() => ({ x: 0, y: 0, count: 0 }));
    ink.forEach((p, i) => {
      const sum = sums[(nearest[i] = find(p))]!;
      sum.x += p.x;
      sum.y += p.y;
      sum.count++;
    });
    points = points.map((p, i) => (sums[i]!.count ? { x: sums[i]!.x / sums[i]!.count, y: sums[i]!.y / sums[i]!.count } : p));
  }
  // The middle of a bend can be beside the line.
  const closest = points.map(() => ({ p: undefined as Place | undefined, distance: Infinity }));
  ink.forEach((p, i) => {
    const best = closest[nearest[i]!]!;
    const at = points[nearest[i]!]!;
    const distance = Math.hypot(p.x - at.x, p.y - at.y);
    if (distance < best.distance) closest[nearest[i]!] = { p, distance };
  });
  points = points.map((p, i) => (closest[i]!.p && closest[i]!.distance > 1 ? closest[i]!.p! : p));
  const find = finder(points, cell, width, height);
  const apart = points.map((p, i) => (n > 1 ? Math.hypot(p.x - points[find(p, i)]!.x, p.y - points[find(p, i)]!.y) : cell)).sort((a, b) => a - b);
  return { points: inOrder(points), gap: Math.max(apart[Math.floor(n / 2)]!, 0.01) };
}

/** Finds the point nearest to a place, without looking at the ones far away. */
function finder(points: readonly Place[], cell: number, width: number, height: number) {
  const [columns, rows] = [Math.ceil(width / cell) + 1, Math.ceil(height / cell) + 1];
  const cells: number[][] = Array.from({ length: columns * rows }, () => []);
  points.forEach((p, i) => cells[Math.floor(p.y / cell) * columns + Math.floor(p.x / cell)]!.push(i));
  return (p: Place, not = -1): number => {
    const [column, row] = [Math.floor(p.x / cell), Math.floor(p.y / cell)];
    let [best, distance] = [-1, Infinity];
    for (let r = 0; r <= Math.max(columns, rows); r++) {
      // Anything in the next ring is at least this far away.
      if (best >= 0 && distance <= (r - 1) * cell) break;
      for (let y = Math.max(0, row - r); y <= Math.min(rows - 1, row + r); y++) {
        const edge = y === row - r || y === row + r;
        for (let x = column - r; x <= column + r; x += edge || !r ? 1 : r * 2) {
          if (x < 0 || x >= columns) continue;
          for (const i of cells[y * columns + x]!) {
            const d = Math.hypot(points[i]!.x - p.x, points[i]!.y - p.y);
            if (d < distance && i !== not) [best, distance] = [i, d];
          }
        }
      }
    }
    return best;
  };
}

/** A part of a picture after zooming by `k` and moving. */
export function movedMark(mark: Mark, k: number, x: number, y: number): Mark {
  switch (mark.kind) {
    case 'lines':
      return { ...mark, width: mark.width * k, ends: mark.ends.map((value, i) => value * k + (i % 2 ? y : x)) };
    case 'area':
      return { ...mark, edge: mark.edge * k, corners: mark.corners.map((p) => ({ x: p.x * k + x, y: p.y * k + y })) };
    case 'text':
      return { ...mark, size: mark.size * k, x: mark.x * k + x, y: mark.y * k + y };
    case 'spots':
      return { ...mark, spots: mark.spots.map((spot) => ({ ...spot, r: spot.r * k, x: spot.x * k + x, y: spot.y * k + y })) };
    case 'box':
      return { ...mark, x: mark.x * k + x, y: mark.y * k + y, width: mark.width * k, height: mark.height * k };
  }
}
