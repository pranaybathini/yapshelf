import { LIVE_GRAPH } from '../../src/components/graph/graph-data';
import { edge, facing, globe, inLines, isSmall, spotsFor, topicSpots, type Look } from '../../src/components/graph/places';

const { nodes, topics } = LIVE_GRAPH;
const look = (over: Partial<Look> = {}): Look => ({ width: 700, height: 520, yaw: 0, pitch: 0, ...over });

describe('the sample graph', () => {
  it('has the 28 chats and says why each one is connected', () => {
    expect(nodes.filter((n) => n.kind === 'chat')).toHaveLength(28);
    for (const node of nodes) for (const { to, why } of node.near) {
      expect(nodes[to], node.name).toBeDefined();
      expect(why).not.toBe('');
    }
    expect(nodes.flatMap((n) => n.near).filter((n) => n.own).length).toBeGreaterThan(3);
  });

  it('stands on a sphere without two dots in one place', () => {
    nodes.forEach((n, i) => {
      expect(Math.hypot(...n.at)).toBeCloseTo(1, 1);
      for (const other of nodes.slice(0, i)) expect(Math.hypot(...n.at.map((v, k) => v - other.at[k]!)), `${n.name} and ${other.name}`).toBeGreaterThan(0.3);
    });
  });
});

describe('where the dots go', () => {
  it('fits the whole sphere in the picture, from every side', () => {
    for (const [width, height] of [[700, 520], [340, 360]] as const) {
      for (let yaw = 0; yaw < 6.3; yaw += 0.7) {
        for (const s of spotsFor(nodes, look({ width, height, yaw, pitch: 0.5 }))) {
          expect(s.x).toBeGreaterThan(8);
          expect(s.x).toBeLessThan(width - 8);
          expect(s.y).toBeGreaterThan(8);
          expect(s.y).toBeLessThan(height - 8);
        }
      }
    }
  });

  it('draws what is in front larger and stronger than what is behind', () => {
    const spots = spotsFor(nodes, look());
    const byDepth = nodes.map((n, i) => ({ z: n.at[2], ...spots[i]! })).sort((a, b) => a.z - b.z);
    expect(byDepth.at(-1)!.size).toBeGreaterThan(byDepth[0]!.size * 1.3);
    expect(byDepth.at(-1)!.ink).toBeGreaterThan(byDepth[0]!.ink * 2);
  });

  it.each([[700, 520], [340, 360]])('puts a chosen chat in the middle with room for the name of everything around it, at %i by %i', (width, height) => {
    nodes.forEach((node, chosen) => {
      const spots = spotsFor(nodes, look({ width, height, chosen }));
      expect(spots[chosen]).toMatchObject({ x: width / 2, y: height / 2, ink: 1 });
      const names = [...(isSmall(width) ? [] : [chosen]), ...node.near.map((n) => n.to)].map((i) => {
        const lines = inLines(nodes[i]!.name);
        const half = (Math.max(...lines.map((l) => l.length)) * 7.2) / 2;
        return { name: nodes[i]!.name, left: spots[i]!.x - half, right: spots[i]!.x + half, top: spots[i]!.y - 10, bottom: spots[i]!.y + 18 + lines.length * 16 };
      });
      names.forEach((a, i) => {
        expect(a.left, a.name).toBeGreaterThanOrEqual(0);
        expect(a.right, a.name).toBeLessThanOrEqual(width);
        expect(a.top, a.name).toBeGreaterThanOrEqual(0);
        expect(a.bottom, a.name).toBeLessThanOrEqual(height);
        for (const b of names.slice(0, i)) expect(a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom, `${a.name} over ${b.name}, around ${node.name}`).toBe(false);
      });
    });
  });

  it('turns the sphere so that a topic faces you', () => {
    topics.forEach((topic, i) => {
      const { yaw, pitch } = facing(topic.at);
      const spot = topicSpots(topics, look({ yaw, pitch }))[i]!;
      const front = Math.max(...topicSpots(topics, look({ yaw, pitch })).map((s) => s.ink));
      expect(spot.ink).toBe(front);
      expect(Math.abs(spot.x - 350)).toBeLessThan(5);
    });
  });
});

it('breaks a long name over a few lines and leaves a short one alone', () => {
  expect(inLines('Trail app')).toEqual(['Trail app']);
  expect(inLines('GPS battery drain on long runs')).toEqual(['GPS battery drain', 'on long runs']);
  for (const n of nodes) expect(inLines(n.name).length).toBeLessThanOrEqual(3);
});

it('keeps every dot inside the edge of the sphere, however it is turned', () => {
  for (const [yaw, pitch] of [[0, 0], [1.3, 0.4], [3, -1.1], [5, 1.2]] as const) {
    const look = { width: 700, height: 540, yaw, pitch };
    const { x, y, r } = edge(look);
    for (const spot of spotsFor(LIVE_GRAPH.nodes, look)) expect(Math.hypot(spot.x - x, spot.y - y)).toBeLessThanOrEqual(r + 0.01);
    const numbers = [...globe(look).matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => Math.hypot(Number(m[1]) - x, Number(m[2]) - y));
    expect(numbers.length).toBeGreaterThan(100);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(r + 0.1);
  }
});
