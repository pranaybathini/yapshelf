import type { KnowledgeGraph, Positioned } from '@yapshelf/core/graph';

interface SpatialPoint extends Positioned {
  z: number;
}

export const initialOrbit = { yaw: -0.32, pitch: 0.16 };

// Keep linked nodes near one another in depth while giving each node a stable position.
export function spatialLayout(points: Positioned[], edges: KnowledgeGraph['edges']) {
  let extent = 1;
  for (const point of points) extent = Math.max(extent, Math.hypot(point.x, point.y));
  const depths = new Map<string, number>();
  const totals = new Map<string, { sum: number; count: number }>();
  for (const { id } of points) {
    let hash = 2166136261;
    for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
    hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
    depths.set(id, ((hash >>> 0) / 0xffffffff - 0.5) * extent);
    totals.set(id, { sum: 0, count: 0 });
  }
  for (const { a, b } of edges) {
    const left = totals.get(a)!;
    const right = totals.get(b)!;
    left.sum += depths.get(b)!;
    right.sum += depths.get(a)!;
    left.count++;
    right.count++;
  }
  return {
    distance: extent * 2.65,
    points: points.map((p) => {
      const { sum, count } = totals.get(p.id)!;
      const own = depths.get(p.id)!;
      return { ...p, z: count ? own * 0.96 + (sum / count) * 0.34 : own };
    }),
  };
}

export function projectScene(scene: ReturnType<typeof spatialLayout>, orbit?: typeof initialOrbit) {
  const cy = Math.cos(orbit?.yaw ?? 0),
    sy = Math.sin(orbit?.yaw ?? 0);
  const cp = Math.cos(orbit?.pitch ?? 0),
    sp = Math.sin(orbit?.pitch ?? 0);
  return scene.points
    .map(({ id, x, y, z }: SpatialPoint) => {
      if (!orbit) return { id, x, y, depth: 0, scale: 1 };
      const rotatedZ = z * cy - x * sy;
      const depth = y * sp + rotatedZ * cp;
      const scale = scene.distance / (scene.distance - depth);
      return { id, x: (x * cy + z * sy) * scale, y: (y * cp - rotatedZ * sp) * scale, depth, scale };
    })
    .sort((a, b) => a.depth - b.depth);
}

/** Separate the busiest communities in the overview, retaining real edges within each one. */
export function topicScene(graph: KnowledgeGraph, first: number, count: number) {
  const clusters = graph.clusters.slice(first, first + count);
  const points: Positioned[] = [];
  const hubs = new Map<string, string>();
  const cols = Math.min(clusters.length, count === 4 ? 2 : 3);
  clusters.forEach((cluster, i) => {
    const group = graph.nodes
      .filter((n) => n.cluster === cluster.index)
      .sort((a, b) => b.degree - a.degree)
      .slice(0, 22);
    // Stagger the middle row to make space between the topic captions.
    const spread = clusters.length === 7;
    const cx = spread ? [-183, 163, -330, 0, 330, -155, 188][i]! : ((i % cols) - (cols - 1) / 2) * 315;
    const cy = spread
      ? [-224, -237, 0, 6, -12, 213, 225][i]!
      : (Math.floor(i / cols) - (Math.ceil(clusters.length / cols) - 1) / 2) * 240;
    group.forEach((n, j) => {
      const angle = j * 2.39996 + i;
      const radius = j ? 34 + Math.sqrt(j) * 14 + 9 * Math.sin(7 * i + 4 * j) : 0;
      points.push({ id: n.id, x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
      if (!j) hubs.set(n.id, cluster.label);
    });
  });
  const ids = new Set(points.map((p) => p.id));
  const edges = graph.edges.filter((e) => ids.has(e.a) && ids.has(e.b));
  const scene = spatialLayout(points, edges);
  for (const p of scene.points) p.z *= 0.16;
  return { scene, hubs };
}
