import { buildGraph } from '@yapshelf/core/graph';
import type { Provider } from '@yapshelf/core/schema';
import type { LibrarySnapshot } from '@yapshelf/core/snapshot';

export type Place = readonly [x: number, y: number];

export interface HeroChat {
  title: string;
  app: Provider;
  /** Position in `topics`. */
  topic: number;
}

/** The picture in one format: where everything stands in a box of `width` by `height`. */
export interface Layout {
  width: number;
  height: number;
  /** How long a shelf is. */
  plank: number;
  shelves: { app: Provider; x: number; y: number }[];
  /** For each chat, where it stands on the shelf of its app. */
  shelf: Place[];
  /** For each chat, where it is among the chats it belongs with. */
  place: Place[];
  /** The name of each topic. In the lower half it hangs under the lowest dot. */
  labels: { at: Place; below?: true }[];
}

export interface HeroGraph {
  chats: HeroChat[];
  /** Pairs of positions in `chats`. `own` marks a link someone made by hand. */
  links: { a: number; b: number; own?: true }[];
  topics: { name: string; chats: number }[];
  /** For the screen of a laptop. */
  wide: Layout;
  /** For a phone. */
  tall: Layout;
}

interface Format {
  width: number;
  height: number;
  /** The left end of the shelves next to each other, and how long each is. */
  columns: number[];
  plank: number;
  level: { first: number; step: number };
  /** Where each topic goes, largest first, with room for the names. */
  centres: Place[];
  /** What the dots may cover, with room for their size and the names above them. */
  area: { left: number; right: number; top: number; bottom: number };
  /** Half the width of a letter at the size the names have there. */
  letter: number;
  /** From the highest dot of a topic up to its name, and from the lowest one down. */
  above: number;
  below: number;
  /** The space that two dots of one topic keep. */
  apart: number;
}

/** A bookcase of two shelves on each of four levels. The name of the app is on the edge of its shelf. */
const WIDE: Format = {
  width: 980,
  height: 528,
  columns: [0, 516],
  plank: 464,
  level: { first: 82, step: 132 },
  centres: [
    [165, 165],
    [500, 150],
    [835, 165],
    [690, 430],
    [250, 430],
  ],
  area: { left: 40, right: 940, top: 72, bottom: 464 },
  letter: 8.8,
  above: 30,
  below: 25,
  apart: 96,
};
/** A narrow bookcase with one shelf on each level. */
const TALL: Format = {
  width: 560,
  height: 760,
  columns: [0],
  plank: 560,
  level: { first: 76, step: 106 },
  centres: [
    [150, 170],
    [410, 330],
    [150, 450],
    [420, 620],
    [150, 660],
  ],
  area: { left: 34, right: 526, top: 84, bottom: 690 },
  letter: 7.4,
  above: 34,
  below: 26,
  apart: 92,
};
const BOOK = { first: 28, step: 40 };

/** The sample library as the picture on the home page needs it. The app finds the topics and the links. */
export function heroGraph(snapshot: LibrarySnapshot): HeroGraph {
  const graph = buildGraph(snapshot);
  const nodes = graph.nodes.filter((n) => n.kind === 'conversation');
  const providers = new Map(snapshot.conversations.map((c) => [c.id, c]));
  const topics = [...graph.clusters].sort((a, b) => b.conversations - a.conversations);
  const chats = nodes
    .map((n) => ({ id: n.id, title: n.label, app: providers.get(n.ref)!.provider, started: providers.get(n.ref)!.createdAt ?? 0, topic: topics.findIndex((t) => t.index === n.cluster) }))
    .sort((a, b) => a.started - b.started);
  const at = new Map(chats.map((c, i) => [c.id, i]));
  const links = graph.edges.flatMap((e) => {
    const a = at.get(e.a);
    const b = at.get(e.b);
    return a === undefined || b === undefined ? [] : [{ a, b, ...(e.kind === 'link' ? { own: true as const } : {}) }];
  });

  const byApp = new Map<Provider, number[]>();
  chats.forEach((c, i) => byApp.set(c.app, [...(byApp.get(c.app) ?? []), i]));
  const apps = [...byApp].sort((a, b) => b[1].length - a[1].length);

  const layout = (format: Format): Layout => {
    const { width, height, columns, plank, level } = format;
    const shelves = apps.map(([app], i) => ({ app, x: columns[i % columns.length]!, y: level.first + Math.floor(i / columns.length) * level.step }));
    const place = arrange(chats.map((c) => c.topic), links, format);
    return {
      width,
      height,
      plank,
      shelves,
      shelf: chats.map((c, i) => {
        const { x, y } = shelves.find((s) => s.app === c.app)!;
        return [x + BOOK.first + byApp.get(c.app)!.indexOf(i) * BOOK.step, y];
      }),
      place,
      labels: topics.map((t, i) => {
        const mine = place.filter((_, n) => chats[n]!.topic === i);
        const across = mine.map(([x]) => x);
        const down = mine.map(([, y]) => y);
        const lower = (format.centres[i]?.[1] ?? 0) > height * 0.55;
        // The whole name stays in the picture, also at the larger size it has on a phone.
        const half = t.label.length * format.letter;
        const middle = Math.min(width - half, Math.max(half, (Math.min(...across) + Math.max(...across)) / 2));
        return { at: [Math.round(middle), lower ? Math.max(...down) + format.below : Math.min(...down) - format.above], ...(lower ? { below: true as const } : {}) };
      }),
    };
  };

  return {
    chats: chats.map(({ title, app, topic }) => ({ title, app, topic })),
    links,
    topics: topics.map((t) => ({ name: t.label, chats: t.conversations })),
    wide: layout(WIDE),
    tall: layout(TALL),
  };
}

/** Chats that are linked end up near each other, inside the area of their topic. Always gives the same result. */
function arrange(topicOf: number[], links: { a: number; b: number }[], { width, height, centres, area, apart }: Format): Place[] {
  const seen = new Map<number, number>();
  const spots = topicOf.map((topic) => {
    const n = seen.get(topic) ?? 0;
    seen.set(topic, n + 1);
    const [x, y] = centres[topic] ?? [width / 2, height / 2];
    return { x: x + Math.cos(n * 2.4) * 18 * Math.sqrt(n), y: y + Math.sin(n * 2.4) * 18 * Math.sqrt(n), dx: 0, dy: 0 };
  });
  for (let step = 0; step < 600; step++) {
    const heat = 1 - step / 600;
    spots.forEach((a, i) => {
      spots.forEach((b, j) => {
        if (i === j) return;
        const x = a.x - b.x;
        const y = a.y - b.y;
        const far = Math.max(1, Math.hypot(x, y));
        const wanted = topicOf[i] === topicOf[j] ? apart : apart * 1.56;
        if (far < wanted) {
          a.dx += (x / far) * (wanted - far) * 0.18;
          a.dy += (y / far) * (wanted - far) * 0.18;
        }
      });
      const [cx, cy] = centres[topicOf[i]!] ?? [width / 2, height / 2];
      a.dx += (cx - a.x) * 0.045;
      a.dy += (cy - a.y) * 0.045;
    });
    for (const { a, b } of links) {
      const one = spots[a]!;
      const other = spots[b]!;
      const pull = topicOf[a] === topicOf[b] ? 0.03 : 0.004;
      const x = (other.x - one.x) * pull;
      const y = (other.y - one.y) * pull;
      one.dx += x;
      one.dy += y;
      other.dx -= x;
      other.dy -= y;
    }
    for (const s of spots) {
      s.x += s.dx * heat;
      s.y += s.dy * heat;
      s.dx = 0;
      s.dy = 0;
    }
  }
  const fit = (values: number[], from: number, to: number) => {
    const low = Math.min(...values);
    const scale = (to - from) / (Math.max(...values) - low);
    return values.map((v) => Math.round(from + (v - low) * scale));
  };
  const across = fit(spots.map((s) => s.x), area.left, area.right);
  const down = fit(spots.map((s) => s.y), area.top, area.bottom);
  return spots.map((_, i) => [across[i]!, down[i]!] as const);
}
