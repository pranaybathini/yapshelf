import { describe, expect, it } from 'vitest';
import { DIAGRAM_FORMATS, DIAGRAM_INFO, diagramOf, problemWith, renderDiagram, topicsDiagram, type DiagramFormat, type DiagramSource } from '../../src/diagram/index';
import { spread } from '../../src/diagram/spread';
import type { GraphEdge, GraphNode, KnowledgeGraph } from '../../src/graph';

const chat = (id: string, label: string, cluster: number): GraphNode => ({ id: `c:${id}`, kind: 'conversation', label, ref: id, weight: 1, cluster, degree: 1 });
const link = (a: string, b: string, kind: GraphEdge['kind'] = 'similar'): GraphEdge => ({ a: `c:${a}`, b: `c:${b}`, kind, weight: 0.5 });
const graph: KnowledgeGraph = {
  nodes: [chat('a', 'Mulch depth', 0), chat('b', 'Worm bins', 0), chat('c', 'Bee hotels', 1), chat('d', 'Hedge plants', 1), chat('e', 'Tax form', -1), { ...chat('t', '#reading', 0), id: 't:reading', kind: 'tag' }],
  edges: [link('a', 'b'), link('b', 'c'), link('a', 'd', 'link'), link('c', 'd'), { a: 'c:a', b: 't:reading', kind: 'tag', weight: 1 }],
  clusters: [
    { index: 0, label: '#soil, compost, worms', terms: [], conversations: 2, size: 3 },
    { index: 1, label: 'My bees, 2026', terms: [], conversations: 2, size: 2, own: true },
  ],
};
const day = Date.UTC(2026, 4, 9);
const source: DiagramSource = {
  title: 'My graph',
  placeOf: (id) => ({ x: id.charCodeAt(2) * 10, y: id.charCodeAt(2) % 3 }),
  colourOf: (cluster) => ['#037c5d', '#ab890d'][cluster],
  chats: new Map(['a', 'b', 'c', 'd', 'e'].map((id) => [id, { provider: 'claude' as const, savedAt: day + 1, createdAt: day }])),
};
const everything = diagramOf(graph, source);
const say = (format: DiagramFormat, diagram = everything) => renderDiagram(diagram, format);

describe('a diagram of the graph', () => {
  it('has every dot with its topic, app and date, and every link with its reason', () => {
    expect(everything.nodes).toHaveLength(6);
    expect(everything.nodes[0]).toMatchObject({ label: 'Mulch depth', kind: 'chat', group: 0, app: 'Claude', date: day });
    expect(everything.links.map((l) => l.reason)).toEqual(['similar', 'similar', 'link', 'similar', 'tag']);
    expect(everything.groups.map((g) => g.label)).toEqual(['Soil, compost', 'My bees, 2026']);
  });

  it('can hold a part, with only the links inside it', () => {
    const part = diagramOf(graph, source, new Set(['c:a', 'c:b', 'c:d']));
    expect(part.nodes.map((n) => n.label)).toEqual(['Mulch depth', 'Worm bins', 'Hedge plants']);
    expect(part.links.map((l) => [l.a, l.b])).toEqual([['c:a', 'c:b'], ['c:a', 'c:d']]);
  });

  it('can show topics as boxes, with the number of links between them', () => {
    const topics = topicsDiagram(graph, source);
    expect(topics.nodes.map((n) => n.label)).toEqual(['Soil, compost (2 chats)', 'My bees, 2026 (2 chats)', 'Other chats (1 chat)']);
    expect(topics.links).toEqual([expect.objectContaining({ label: '2 links' })]);
  });
});

describe('boxes', () => {
  it('never lie on each other, however crowded the map is, and keep their sides', () => {
    // 900 dots in 30 tight clumps, some of them on exactly the same spot.
    const boxes = Array.from({ length: 900 }, (_, i) => ({ x: Math.cos(i % 30) * 300 + (i % 7), y: Math.sin(i % 30) * 300 + (i % 5), width: 190, height: 42 + (i % 3) * 18 }));
    const start = performance.now();
    const placed = spread(boxes, 16);
    expect(performance.now() - start).toBeLessThan(3000);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = 0; j < i; j++) {
        const [a, b] = [placed[i]!, placed[j]!];
        const apart = Math.abs(a.x - b.x) >= 190 || Math.abs(a.y - b.y) >= (boxes[i]!.height + boxes[j]!.height) / 2;
        if (!apart) throw new Error(`${i} and ${j} overlap`);
      }
    }
    expect(placed[0]!.x).toBeGreaterThan(placed[3]!.x);
  });
});

describe('every format', () => {
  it('has a name, says what it is for, and gives the same file for the same graph', () => {
    for (const format of DIAGRAM_FORMATS) {
      expect(DIAGRAM_INFO[format].summary.length).toBeGreaterThan(20);
      expect(say(format)).toBe(say(format));
      for (const label of ['Mulch depth', 'Hedge plants', 'Tax form']) expect(say(format)).toContain(label);
    }
  });

  it('writes files that keep links attached to their boxes', () => {
    const drawio = say('drawio');
    expect(drawio.match(/vertex="1"/g)).toHaveLength(6);
    expect(drawio.match(/edge="1"[^>]*source="n\d+" target="n\d+"/g)).toHaveLength(5);
    const canvas = JSON.parse(say('canvas'));
    expect(canvas.nodes).toHaveLength(6);
    const ids = new Set(canvas.nodes.map((n: { id: string }) => n.id));
    expect(canvas.edges.every((e: { fromNode: string; toNode: string }) => ids.has(e.fromNode) && ids.has(e.toNode))).toBe(true);
    const { elements } = JSON.parse(say('excalidraw'));
    const arrows = elements.filter((e: { type: string }) => e.type === 'arrow');
    expect(arrows).toHaveLength(5);
    for (const arrow of arrows) {
      const box = elements.find((e: { id: string }) => e.id === arrow.startBinding.elementId);
      expect(box.boundElements).toContainEqual({ id: arrow.id, type: 'arrow' });
    }
    const mermaid = say('mermaid').split('\n');
    expect(mermaid[0]).toBe('flowchart LR');
    expect(mermaid.filter((l) => l.trim().startsWith('subgraph'))).toHaveLength(2);
    expect(mermaid.filter((l) => / (---|===) /.test(l))).toHaveLength(5);
    expect(mermaid.find((l) => l.includes('classDef g0'))).toMatch(/fill:#[0-9a-f]{6},stroke:#037c5d,color:#/);
    expect(say('graphml').match(/<edge /g)).toHaveLength(5);
    expect(JSON.parse(say('json')).nodes[0]).toMatchObject({ label: 'Mulch depth', topic: 'Soil, compost', date: '2026-05-09' });
  });

  it('puts text in the middle of its Excalidraw box, and the number of links on the line', () => {
    const long = diagramOf({ ...graph, nodes: [chat('a', 'How deep should the mulch around young trees be', 0), chat('b', '東京の庭で育てる野菜の種類と時期について', 0)], edges: [] }, source);
    type Element = { id: string; type: string; x: number; y: number; width: number; height: number; text: string; originalText: string; containerId?: string };
    const elements: Element[] = JSON.parse(say('excalidraw', long)).elements;
    const texts = elements.filter((e) => e.type === 'text');
    expect(texts.map((t) => t.text)).toEqual(['How deep should the\nmulch around young trees\nbe', '東京の庭で育てる野菜の種\n類と時期について']);
    expect(texts[0]!.originalText).toBe('How deep should the mulch around young trees be');
    for (const t of texts) {
      const box = elements.find((e) => e.id === t.containerId)!;
      expect(t.height).toBeLessThan(box.height);
      expect(t.y + t.height / 2).toBeCloseTo(box.y + box.height / 2);
      expect(t.x + t.width / 2).toBeCloseTo(box.x + box.width / 2);
    }
    const topics = JSON.parse(say('excalidraw', topicsDiagram(graph, source))).elements;
    const line = topics.find((e: Element) => e.type === 'arrow');
    expect(line.boundElements).toHaveLength(1);
    expect(topics.find((e: Element) => e.id === line.boundElements[0].id)).toMatchObject({ text: '2 links', containerId: line.id });
  });

  it('draws more links between two topics as a thicker line', () => {
    const more = { ...graph, nodes: [...graph.nodes, chat('f', 'Fern', 2)], edges: [...graph.edges, link('f', 'a')], clusters: [...graph.clusters, { index: 2, label: 'ferns', terms: [], conversations: 1, size: 1 }] };
    const widths = [...say('drawio', topicsDiagram(more, source)).matchAll(/endArrow=none;[^"]*strokeWidth=([\d.]+)/g)].map((m) => Number(m[1]));
    expect(widths).toHaveLength(2);
    expect(widths[0]).toBeGreaterThan(widths[1]!);
  });

  it('lists chats without a link in the spreadsheet too', () => {
    const rows = say('csv').slice(1).trim().split('\r\n');
    expect(rows[0]).toBe('from,from_topic,from_app,from_date,to,to_topic,to_app,to_date,reason,strength');
    expect(rows).toHaveLength(1 + 5 + 1);
    expect(rows.at(-1)).toBe('Tax form,,Claude,2026-05-09,,,,,,');
    expect(rows[3]).toContain('Linked by you');
  });
});

describe('text that somebody else wrote', () => {
  const nasty = ['"><img src=x onerror=alert(1)>', '![x](https://evil.example/a.png) [[note]]', '=HYPERLINK("https://evil.example")', 'end]"\n  click n0 "https://evil.example"', 'null\u0000 bell\u0007 half\ud83d', '`${1}` & <b>bold</b>'];
  const hostile = diagramOf(
    { nodes: nasty.map((label, i) => chat(String(i), label, 0)), edges: [link('0', '1')], clusters: [{ index: 0, label: '</data><script>, "x', terms: [], conversations: 6, size: 6 }] },
    { ...source, title: '<script>"title"', chats: new Map() },
  );

  it('stays text in XML files', () => {
    for (const format of ['drawio', 'graphml'] as const) {
      const xml = say(format, hostile);
      expect(xml).not.toMatch(/<(img|script|b)\b/);
      // eslint-disable-next-line no-control-regex
      expect(xml).not.toMatch(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/);
      expect(xml).not.toMatch(/\p{Surrogate}/u);
    }
    // draw.io shows a label as a web page unless it is told not to.
    expect(say('drawio', hostile)).not.toContain('html=1');
    expect(say('drawio', hostile).match(/vertex="1"/g)).toHaveLength(6);
  });

  it('is not Markdown in an Obsidian canvas, so opening it loads nothing', () => {
    const texts: string[] = JSON.parse(say('canvas', hostile)).nodes.map((n: { text: string }) => n.text);
    expect(texts[1]).not.toMatch(/(^|[^\\])[![\]()<]/);
    expect(texts[0]).not.toMatch(/(^|[^\\])</);
  });

  it('cannot end a box or add a line in Mermaid', () => {
    const lines = say('mermaid', hostile).split('\n');
    expect(lines.some((l) => l.trim().startsWith('click'))).toBe(false);
    for (const line of lines.filter((l) => /^\s*n\d+\["/.test(l))) expect(line).toMatch(/^\s*n\d+\["[^"<>[\]`\\]*"\](:::\w+)?$/);
  });

  it('cannot run as a formula in a spreadsheet', () => {
    expect(say('csv', hostile)).toContain(`"'=HYPERLINK(`);
  });
});

describe('a graph that is too large', () => {
  const nodes = Array.from({ length: 700 }, (_, i) => chat(String(i), `Chat ${i}`, 0));
  const large = diagramOf({ nodes, edges: nodes.slice(1).map((_, i) => link(String(i), String(i + 1))), clusters: [] }, source);

  it('has an overview that is still readable: the largest topics and your own groups, and the rest in one box', () => {
    // 200 topics of 1 to 200 chats, each linked to every other one. The smallest is a group made by hand.
    const sizes = Array.from({ length: 200 }, (_, i) => i + 1);
    const many = sizes.flatMap((size, cluster) => Array.from({ length: size }, (_, i) => chat(`${cluster}-${i}`, `Chat ${cluster}-${i}`, cluster)));
    const edges = sizes.flatMap((_, a) => sizes.slice(a + 1).map((_, i) => link(`${a}-0`, `${a + 1 + i}-0`)));
    const clusters = sizes.map((size, index) => ({ index, label: `topic ${size}`, terms: [], conversations: size, size, ...(size === 1 && { own: true as const }) }));
    const overview = topicsDiagram({ nodes: many, edges, clusters }, source);
    expect(overview.nodes).toHaveLength(30);
    expect(overview.nodes.map((n) => n.label)).toEqual(expect.arrayContaining(['topic 1 (1 chat)', 'Topic 200 (200 chats)', 'Topic 173 (173 chats)']));
    const others = many.length - 1 - sizes.slice(-28).reduce((a, b) => a + b);
    expect(overview.nodes.at(-1)!.label).toBe(`Other chats (${others} chats)`);
    // The other chats have nothing in common, so what they are linked to says nothing.
    expect(overview.links.some((l) => l.a === 'topic:-1' || l.b === 'topic:-1')).toBe(false);
    expect(problemWith(overview, 'mermaid')).toBeUndefined();
  });

  it('says so for Mermaid, which would not draw it, and is fine elsewhere', () => {
    expect(problemWith(large, 'mermaid')).toMatch(/500 links.*699/);
    expect(problemWith(everything, 'mermaid')).toBeUndefined();
    for (const format of DIAGRAM_FORMATS) if (format !== 'mermaid') expect(problemWith(large, format)).toBeUndefined();
  });
});
