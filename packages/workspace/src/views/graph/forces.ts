/**
 * The physics of the graph: linked dots pull together, all dots push apart, and a weak pull to the middle keeps
 * everything on one map. It moves a little on every `step`, so the page can show it settle and react to a drag.
 *
 * Nothing here is random: the same library settles into the same map.
 */
export interface ForceNode {
  id: string;
  /** Dots of one cluster start side by side. -1 is no cluster. */
  cluster: number;
  /** How strongly it is drawn to the middle of its cluster, 0 to 1. */
  pull: number;
}

export interface ForceLink {
  /** Positions in the list of nodes. */
  a: number;
  b: number;
  /** 0 to 1. */
  weight: number;
  /** Too weak to pull its dots out of their clusters. */
  slack?: boolean;
}

export interface ForceSettings {
  /** How hard dots push each other away. */
  repel: number;
  /** How long a link wants to be. */
  distance: number;
  /** How strongly everything is drawn to the middle. */
  centre: number;
}

export const DEFAULT_FORCES: ForceSettings = { repel: 90, distance: 44, centre: 0.045 };

export interface Place {
  x: number;
  y: number;
}

const COOLING = 0.0228;
const COLD = 0.0015;
const FRICTION = 0.6;
const GOLDEN = 2.399963229728653;

/** Groups the dots into squares of squares, so far away dots can push as one. */
class Tree {
  private kids = new Int32Array(4 * 256);
  private body = new Int32Array(256);
  private mass = new Float64Array(256);
  private sumX = new Float64Array(256);
  private sumY = new Float64Array(256);
  private count = 0;
  private left = 0;
  private top = 0;
  private size = 1;
  private readonly stack: number[] = [];

  private add(): number {
    if (this.count === this.body.length) {
      const grow = <T extends Int32Array | Float64Array>(old: T, into: T) => (into.set(old), into);
      const n = this.count * 2;
      this.kids = grow(this.kids, new Int32Array(4 * n));
      this.body = grow(this.body, new Int32Array(n));
      this.mass = grow(this.mass, new Float64Array(n));
      this.sumX = grow(this.sumX, new Float64Array(n));
      this.sumY = grow(this.sumY, new Float64Array(n));
    }
    const cell = this.count++;
    this.kids.fill(-1, cell * 4, cell * 4 + 4);
    this.body[cell] = -1;
    this.mass[cell] = this.sumX[cell] = this.sumY[cell] = 0;
    return cell;
  }

  build(x: Float64Array, y: Float64Array) {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < x.length; i++) {
      x0 = Math.min(x0, x[i]!);
      x1 = Math.max(x1, x[i]!);
      y0 = Math.min(y0, y[i]!);
      y1 = Math.max(y1, y[i]!);
    }
    this.left = x0;
    this.top = y0;
    this.size = Math.max(1, x1 - x0, y1 - y0);
    this.count = 0;
    this.add();
    for (let i = 0; i < x.length; i++) this.insert(i, x, y);
  }

  private insert(i: number, x: Float64Array, y: Float64Array) {
    let [cell, left, top, half] = [0, this.left, this.top, this.size / 2];
    // Dots in exactly the same spot share the smallest square.
    for (let depth = 0; ; depth++) {
      const resident = this.body[cell]!;
      const isEmpty = this.mass[cell] === 0;
      this.mass[cell]!++;
      this.sumX[cell]! += x[i]!;
      this.sumY[cell]! += y[i]!;
      if (isEmpty) {
        this.body[cell] = i;
        return;
      }
      if (depth > 22) return;
      const quarter = (j: number) => (x[j]! >= left + half ? 1 : 0) + (y[j]! >= top + half ? 2 : 0);
      if (resident >= 0) {
        this.body[cell] = -1;
        const kid = this.add();
        this.kids[cell * 4 + quarter(resident)] = kid;
        this.body[kid] = resident;
        this.mass[kid] = 1;
        this.sumX[kid] = x[resident]!;
        this.sumY[kid] = y[resident]!;
      }
      const q = quarter(i);
      let kid = this.kids[cell * 4 + q]!;
      if (kid < 0) {
        kid = this.add();
        this.kids[cell * 4 + q] = kid;
      }
      if (q & 1) left += half;
      if (q & 2) top += half;
      half /= 2;
      cell = kid;
    }
  }

  /** Pushes dot `i` away from all others by changing its speed. */
  push(i: number, x: Float64Array, y: Float64Array, vx: Float64Array, vy: Float64Array, strength: number) {
    const { stack } = this;
    stack.length = 0;
    stack.push(0, this.size);
    while (stack.length) {
      const size = stack.pop()!;
      const cell = stack.pop()!;
      if (this.body[cell] === i) continue;
      const mass = this.mass[cell]!;
      let dx = x[i]! - this.sumX[cell]! / mass;
      let dy = y[i]! - this.sumY[cell]! / mass;
      let square = dx * dx + dy * dy;
      if (this.body[cell]! < 0 && size * size > square * 0.8) {
        for (let q = 0; q < 4; q++) {
          const kid = this.kids[cell * 4 + q]!;
          if (kid >= 0) stack.push(kid, size / 2);
        }
        continue;
      }
      if (square < 1e-6) {
        dx = Math.cos(i * GOLDEN);
        dy = Math.sin(i * GOLDEN);
        square = 1;
      }
      const force = (strength * mass) / Math.max(square, 30);
      vx[i]! += dx * force;
      vy[i]! += dy * force;
    }
  }
}

/** Clusters on a spiral from the middle outwards, the largest first, each a small spiral of its own. */
function firstPlaces(nodes: readonly ForceNode[], gap: number): Place[] {
  const clusters = new Map<number, number[]>();
  nodes.forEach((n, i) => clusters.set(n.cluster, [...(clusters.get(n.cluster) ?? []), i]));
  const groups = [...clusters].filter(([c]) => c >= 0).map(([, members]) => members).sort((a, b) => b.length - a.length);
  groups.push(...(clusters.get(-1) ?? []).map((i) => [i]));
  const places: Place[] = [];
  let before = 0;
  groups.forEach((members, g) => {
    const r = gap * Math.sqrt(before + members.length / 2);
    const middle = { x: Math.cos(g * GOLDEN) * r, y: Math.sin(g * GOLDEN) * r };
    members.forEach((i, j) => {
      const own = gap * 0.6 * Math.sqrt(j);
      places[i] = { x: middle.x + Math.cos(j * GOLDEN) * own, y: middle.y + Math.sin(j * GOLDEN) * own };
    });
    before += members.length;
  });
  return places;
}

export type Forces = ReturnType<typeof createForces>;

export function createForces(
  nodes: readonly ForceNode[],
  links: readonly ForceLink[],
  opts: { settings?: ForceSettings; at?: (id: string) => Place | undefined; heat?: number } = {},
) {
  const n = nodes.length;
  let settings = opts.settings ?? DEFAULT_FORCES;
  const start = firstPlaces(nodes, 24);
  const x = Float64Array.from(nodes, (node, i) => (opts.at?.(node.id) ?? start[i]!).x);
  const y = Float64Array.from(nodes, (node, i) => (opts.at?.(node.id) ?? start[i]!).y);
  const vx = new Float64Array(n);
  const vy = new Float64Array(n);
  const tree = new Tree();

  const degree = new Float64Array(n);
  for (const l of links) {
    degree[l.a]!++;
    degree[l.b]!++;
  }
  const clusterCount = nodes.reduce((most, node) => Math.max(most, node.cluster + 1), 0);
  const middleX = new Float64Array(clusterCount);
  const middleY = new Float64Array(clusterCount);
  const members = new Float64Array(clusterCount);
  for (const node of nodes) if (node.cluster >= 0) members[node.cluster]!++;

  let heat = opts.heat ?? 1;
  let goal = 0;
  let held: { i: number; x: number; y: number } | undefined;
  let places: readonly Place[] | undefined;
  let freeAfter = false;

  function keepHeld() {
    if (!held) return;
    x[held.i] = held.x;
    y[held.i] = held.y;
    vx[held.i] = vy[held.i] = 0;
  }

  /** Each dot covers part of what is left on every step, some a little quicker, so a shape forms like a flock. */
  function towardsPlaces(to: readonly Place[]): boolean {
    let furthest = 0;
    for (let i = 0; i < n; i++) {
      const rate = 0.075 + 0.05 * (((i * 7919) % 101) / 101);
      const [dx, dy] = [to[i]!.x - x[i]!, to[i]!.y - y[i]!];
      furthest = Math.max(furthest, Math.abs(dx), Math.abs(dy));
      x[i]! += dx * rate;
      y[i]! += dy * rate;
      vx[i] = vy[i] = 0;
    }
    keepHeld();
    if (held || furthest > 0.2) return true;
    to.forEach((p, i) => {
      x[i] = p.x;
      y[i] = p.y;
    });
    if (freeAfter) places = undefined;
    return false;
  }

  function step(): boolean {
    if (!n) return false;
    if (places) return towardsPlaces(places);
    heat += (goal - heat) * COOLING;
    if (heat < COLD && !held) return false;

    tree.build(x, y);
    for (let i = 0; i < n; i++) tree.push(i, x, y, vx, vy, settings.repel * heat);

    for (const l of links) {
      const dx = x[l.b]! + vx[l.b]! - x[l.a]! - vx[l.a]! || 1e-3;
      const dy = y[l.b]! + vy[l.b]! - y[l.a]! - vy[l.a]! || 1e-3;
      const length = Math.sqrt(dx * dx + dy * dy);
      const strength = ((0.25 + 0.75 * l.weight) * (l.slack ? 0.06 : 1)) / Math.min(degree[l.a]!, degree[l.b]!);
      const force = ((length - settings.distance) / length) * heat * strength;
      // The dot with fewer links moves more.
      const share = degree[l.a]! / (degree[l.a]! + degree[l.b]!);
      vx[l.b]! -= dx * force * share;
      vy[l.b]! -= dy * force * share;
      vx[l.a]! += dx * force * (1 - share);
      vy[l.a]! += dy * force * (1 - share);
    }

    middleX.fill(0);
    middleY.fill(0);
    for (let i = 0; i < n; i++) {
      const c = nodes[i]!.cluster;
      if (c < 0) continue;
      middleX[c]! += x[i]! / members[c]!;
      middleY[c]! += y[i]! / members[c]!;
    }
    for (let i = 0; i < n; i++) {
      const { cluster, pull } = nodes[i]!;
      if (cluster >= 0) {
        vx[i]! += (middleX[cluster]! - x[i]!) * pull * heat;
        vy[i]! += (middleY[cluster]! - y[i]!) * pull * heat;
      }
      vx[i] = (vx[i]! - x[i]! * settings.centre * heat) * FRICTION;
      vy[i] = (vy[i]! - y[i]! * settings.centre * heat) * FRICTION;
      x[i]! += vx[i]!;
      y[i]! += vy[i]!;
    }
    keepHeld();
    return true;
  }

  const warm = (to = 0.4) => {
    heat = Math.max(heat, to);
  };

  return {
    x,
    y,
    /** Moves everything a little. False once nothing moves any more. */
    step,
    warm,
    /** Holds a dot in place, as when it is dragged. The others make way. */
    hold(i: number, atX: number, atY: number) {
      held = { i, x: atX, y: atY };
      goal = 0.3;
      warm(0.12);
      keepHeld();
    },
    release() {
      held = undefined;
      goal = 0;
    },
    /** Sends every dot to its own place, and lets go of them there if asked. With no places the physics takes over at once. */
    arrange(to: readonly Place[] | undefined, thenFree = false) {
      if (places && !to) warm(0.8);
      places = to;
      freeAfter = thenFree;
    },
    set(next: ForceSettings) {
      settings = next;
      warm();
    },
  };
}
