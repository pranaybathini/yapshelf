import { clusterTitle, type GraphEdge, type GraphNode, type KnowledgeGraph } from '@yapshelf/core/graph';
import type { Drawing, Film, Mark, Spot } from '@yapshelf/core/drawing';
import { monthYear, plural } from '../../format';
import { paintMarks, textWidth } from '../export/paint';
import { createForces, type Forces, type Place } from './forces';
import { namesInTheClear, type Placed, placeNames, shorten, shortenTo, type Wanted } from './labels';
import { clusterHues, css, DEFAULT_LOOK, forcesOf, mix, readPalette, type GraphLook, type Palette, type Rgb } from './look';
import { movedMark, type Chart, type Shape } from './shapes';
import { between, fitInside, fitView, stageFor, viewOn, zoomAt, type Size, type View } from './view';

/** What the page hears from the graph. */
export interface StageEvents {
  /** A dot was clicked, or the empty space. `more` when Shift was held. */
  click(id: string | undefined, more: boolean): void;
  open(id: string): void;
  /** The dots inside a box drawn with Shift held. */
  box(ids: string[]): void;
  /** While the history plays: the date it has reached. Nothing at the end. */
  played(date: number | undefined): void;
}

export interface Light {
  /** One node, shown with its own links. */
  selected?: string;
  /** Several nodes, such as a topic or search results. */
  ids?: ReadonlySet<string>;
  /** Dots with a ring around them: the ones picked by hand. */
  rings?: ReadonlySet<string>;
  /** Moves the map to what is lit. */
  follow?: boolean;
}

/** What goes into a file. */
export interface StillOptions {
  title: string;
  /** Only these are in colour. Nothing for all of them. */
  only?: ReadonlySet<string>;
  /** Keeps the others, in grey. */
  rest?: boolean;
  names?: boolean;
  /** Without a background. */
  clear?: boolean;
}

/** The same, with the dots by their number. */
interface Still {
  has: (i: number) => boolean;
  part: boolean;
  rest: boolean;
  names: boolean;
}

interface Dot {
  node: GraphNode;
  /** Its size before zoom and settings. */
  base: number;
  color: Rgb;
  /** 1 in its own colour, 0 grey. */
  shade: number;
  /** 0 before the history reaches it, 1 after. */
  shown: number;
  date: number;
}

interface Line {
  a: number;
  b: number;
  edge: GraphEdge;
}

/** Where dots were when the page was left, so that coming back does not start over. */
const remembered = new Map<string, Place>();

/** Everything that decides how the graph is drawn. */
interface Scene {
  size: Size;
  view: View;
  palette: Palette;
  look: GraphLook;
  graph: KnowledgeGraph;
  framed: boolean;
  hues: Map<number, number>;
  dots: Dot[];
  lines: Line[];
  links: number[][];
  index: Map<string, number>;
  shape: Shape | undefined;
  shapeLines: boolean;
  light: Light;
}

const PLAY_TIME = 9000;
const GROW_TIME = 300;
/** How long the end of the history stays in a video. */
const END_TIME = 2000;
/** Names that someone can read while the video plays. */
const MOST_FILM_TOPICS = 12;
const FILM_SIZE: Size = { width: 1280, height: 720 };

/** How large a dot is some time after the history started: 0 before its turn, 1 a moment after. */
function grown(turn: number, count: number, time: number): number {
  const since = time - (turn / count) * PLAY_TIME;
  const size = since <= 0 ? 0 : 1 - 0.8 ** ((since / 1000) * 60);
  return size > 0.97 ? 1 : size;
}

interface Letters {
  size: number;
  weight: number;
}
const NORMAL: Letters = { size: 12.5, weight: 500 };
const STRONG: Letters = { size: 13, weight: 650 };
const TOPIC: Letters = { size: 13, weight: 620 };

/** A name on its way to the stage. */
interface Name extends Letters {
  text: string;
  at: Placed;
  alpha: number;
  color: Rgb;
}

/** A name in a file, and the dots it belongs to. */
interface StillName extends Name {
  of: number[];
}

/** The corners of the smallest shape without dents around some points, in order. */
function around(points: Place[]): Place[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: Place[]) => {
    const corners: Place[] = [];
    for (const p of list) {
      while (corners.length > 1) {
        const [a, b] = [corners.at(-2)!, corners.at(-1)!];
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0) break;
        corners.pop();
      }
      corners.push(p);
    }
    return corners.slice(0, -1);
  };
  return sorted.length < 3 ? sorted : [...half(sorted), ...half(sorted.reverse())];
}

const cornersOf = (chart: Chart): Place[] => [{ x: 0, y: 0 }, { x: chart.width, y: chart.lanes.at(-1)!.bottom }];

/** A topic with this many dots is large enough to have its name in the middle of it. */
const WRITTEN_ACROSS = 40;

export class GraphStage {
  private events: Partial<StageEvents> = {};
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly watch = new AbortController();
  private readonly resizer: ResizeObserver;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private size: Size = { width: 800, height: 560 };
  private palette: Palette;
  private look: GraphLook = DEFAULT_LOOK;
  private graph: KnowledgeGraph = { nodes: [], edges: [], clusters: [] };
  private framed = false;
  private hues = new Map<number, number>();
  private dots: Dot[] = [];
  private lines: Line[] = [];
  private index = new Map<string, number>();
  private links: number[][] = [];
  private forces: Forces = createForces([], []);
  private shape: Shape | undefined;
  private shapeLines = true;
  private light: Light = {};
  private lit: Set<number> | undefined;
  private quiet = 0;
  private hover = -1;
  private view: View = { k: 1, x: 400, y: 280 };
  /** What the map moves towards: everything, what is lit, or one fixed view. */
  private aim: 'all' | 'lit' | View | undefined = 'all';
  private before: 'all' | View | undefined;
  private frame = 0;
  private nameShade = new Map<string, number>();
  private history: { start: number; order: number[]; month?: string } | undefined;
  private box: { from: Place; to: Place } | undefined;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly still = false,
  ) {
    this.ctx = canvas.getContext('2d');
    this.palette = readPalette(canvas);
    this.resizer = new ResizeObserver(() => this.resize());
    if (canvas.parentElement) this.resizer.observe(canvas.parentElement);
    this.listen();
    this.resize();
  }

  /** Who hears what happens on the map. Replaces the ones before. */
  hear(events: Partial<StageEvents>) {
    this.events = events;
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.watch.abort();
    this.resizer.disconnect();
    this.keepPlaces();
  }

  // ------------------------------------------------------------------ what is shown

  /** Shows a graph. Dots that were there already stay where they are. `framed` keeps every cluster apart. */
  setGraph(graph: KnowledgeGraph, dates: ReadonlyMap<string, number>, framed: boolean) {
    this.keepPlaces();
    const from = this.shape ? new Map(this.dots.map((d, i) => [d.node.id, { x: this.forces.x[i]!, y: this.forces.y[i]! }])) : remembered;
    const isNew = this.graph.nodes.length === 0 || framed !== this.framed;
    const shades = new Map(this.dots.map((d) => [d.node.id, d]));
    this.graph = graph;
    this.framed = framed;
    this.index = new Map(graph.nodes.map((n, i) => [n.id, i]));
    this.dots = graph.nodes.map((node) => ({
      node,
      base: node.kind === 'conversation' ? 3.3 + Math.min(6, Math.sqrt(node.degree) * 1.05) : 5 + Math.min(8, Math.sqrt(node.degree) * 1.2),
      color: this.palette.plain,
      shade: shades.get(node.id)?.shade ?? 1,
      shown: 1,
      date: dates.get(node.ref) ?? 0,
    }));
    this.lines = graph.edges.map((edge) => ({ edge, a: this.index.get(edge.a)!, b: this.index.get(edge.b)! }));
    this.links = graph.nodes.map(() => []);
    for (const l of this.lines) {
      this.links[l.a]!.push(l.b);
      this.links[l.b]!.push(l.a);
    }
    // A project or tag is as old as the first chat in it.
    this.dots.forEach((dot, i) => {
      if (dot.node.kind !== 'conversation') dot.date = Math.min(...this.links[i]!.map((other) => this.dots[other]!.date || Infinity), Date.now());
    });
    const apart = (cluster: number) => framed || !!graph.clusters[cluster]?.own;
    const known = graph.nodes.filter((n) => from.has(n.id)).length;
    const settled = !framed && known > graph.nodes.length * 0.7;
    this.forces = createForces(
      graph.nodes.map((n) => ({ id: n.id, cluster: n.cluster, pull: n.cluster < 0 ? 0 : apart(n.cluster) ? 0.32 : 0.05 })),
      this.lines.map(({ a, b, edge }) => {
        const [from, to] = [graph.nodes[a]!.cluster, graph.nodes[b]!.cluster];
        // A link out of a group must not tear it apart.
        const crosses = from !== to && (apart(from) || apart(to));
        return { a, b, weight: edge.weight, slack: crosses };
      }).filter((l) => !(l.slack && framed)),
      { settings: forcesOf(this.look), at: settled ? (id) => from.get(id) : undefined, heat: settled ? 0.35 : 1 },
    );
    if (!settled && this.ctx) {
      const steps = graph.nodes.length > 1500 ? 40 : graph.nodes.length > 500 ? 90 : 150;
      for (let i = 0; i < steps && this.forces.step(); i++);
    }
    this.recolour();
    this.relight();
    if (this.history) this.history.order = this.oldestFirst();
    if (isNew) {
      this.aim = this.aim === 'lit' ? 'lit' : 'all';
      if (!this.shape) this.view = this.whole();
    }
    this.wake();
  }

  setLook(look: GraphLook) {
    const forces = JSON.stringify(forcesOf(look)) !== JSON.stringify(forcesOf(this.look));
    this.look = look;
    if (forces) {
      this.forces.set(forcesOf(look));
      this.aim ??= 'all';
    }
    this.recolour();
    this.wake();
  }

  /** Reads the colours again after the theme changed. */
  repaint() {
    this.palette = readPalette(this.canvas);
    this.recolour();
    this.wake();
  }

  setLight(light: Light) {
    const wasFree = !this.light.follow;
    this.light = light;
    this.relight();
    if (light.follow && this.lit?.size) {
      if (wasFree) this.before = this.aim === 'lit' ? undefined : (this.aim ?? this.view);
      this.aim = 'lit';
    } else if (!wasFree && !light.follow) {
      this.aim = this.before ?? 'all';
    }
    this.wake();
  }

  /** The nodes in the order in which they fill a shape: topic by topic, the oldest first. */
  private order(): number[] {
    const { dots } = this;
    return dots.map((_, i) => i).sort((a, b) => dots[a]!.node.cluster - dots[b]!.node.cluster || dots[a]!.date - dots[b]!.date || a - b);
  }

  /** Arranges the dots as a picture, or lets them go back to the graph. */
  setShape(shape: Shape | undefined, lines = true) {
    if (!shape && !this.shape) return;
    this.keepPlaces();
    this.shape = shape;
    this.shapeLines = lines;
    this.hover = -1;
    this.recolour();
    if (!shape) {
      const home = this.dots.map((d) => remembered.get(d.node.id));
      this.forces.arrange(home.every((p) => p !== undefined) ? home : undefined, true);
    } else {
      this.forces.arrange(this.goals());
    }
    this.aim = 'all';
    this.wake();
  }

  /** Where the dots are, or will be once they have formed a shape. */
  private goals(): Place[] {
    if (!this.shape) return this.places();
    if (this.shape.chart) return this.shape.places;
    const places: Place[] = [];
    this.order().forEach((i, rank) => (places[i] = this.shape!.places[rank]!));
    return places;
  }

  /** Brings the chats in one by one, in the order they were started. */
  play() {
    this.history = { start: performance.now(), order: this.oldestFirst() };
    this.playTo(this.history.order, 0);
    this.aim = 'all';
    this.wake();
  }

  stop() {
    if (!this.history) return;
    this.history = undefined;
    for (const dot of this.dots) dot.shown = 1;
    this.events.played?.(undefined);
    this.wake();
  }

  fit() {
    this.aim = 'all';
    this.before = undefined;
    this.wake();
  }

  zoom(factor: number) {
    this.free();
    this.aim = zoomAt(this.view, factor, { x: this.size.width / 2, y: this.size.height / 2 });
    this.wake();
  }

  /** Where a node is on the map, whatever part of it is on the stage. */
  readonly placeOf = (id: string): Place | undefined => {
    const i = this.index.get(id);
    return i === undefined ? undefined : { x: this.forces.x[i]!, y: this.forces.y[i]! };
  };

  /** The colour of a topic, app or group, if it has one now. */
  readonly colourOf = (cluster: number): string | undefined => {
    const colour = this.clusterColour(cluster);
    return colour && css(colour);
  };

  /** The whole graph, or a part of it, for a file. It does not depend on the size of the window or on where you are on the map. */
  forFile(options: StillOptions): Drawing {
    const still = this.stillOf(options);
    const goals = this.goals();
    return this.drawnAs(this.pageFor(goals, still), () => {
      const names = this.stillNames(goals, still, true);
      return { ...this.sheet(options), marks: [...this.stillMarks(goals, still), ...names.map((name) => this.nameMark(name))] };
    });
  }

  /** The history as a video, with the dots where they are now. What happens on the page later does not change it. */
  filmFor(options: StillOptions): Film {
    const still = this.stillOf(options);
    const goals = this.goals();
    const shown = goals.map((_, i) => i).filter((i) => still.rest || still.has(i));
    // The grey dots are there from the start.
    const order = this.oldestFirst().filter((i) => still.has(i));
    const { size, view, palette, look, graph, framed, hues, lines, links, index, shape, shapeLines, light } = this;
    const now: Scene = { size, view, palette, look, graph, framed, hues, dots: this.dots.map((dot) => ({ ...dot })), lines, links, index, shape, shapeLines, light };
    const scene: Scene = { ...now, size: FILM_SIZE, view: this.filmView(shown.map((i) => goals[i]!)) };
    // It is too short to read the names of all chats, so those are only in a video of a part.
    const names = this.drawnAs(scene, () => this.stillNames(goals, still, still.part, MOST_FILM_TOPICS));
    return {
      ...this.drawnAs(scene, () => this.sheet(options)),
      seconds: (PLAY_TIME + GROW_TIME + END_TIME) / 1000,
      at: (second) =>
        this.drawnAs(scene, () => {
          const date = this.playTo(order, second * 1000);
          return [...this.stillMarks(goals, still), ...names.flatMap((name) => this.comingName(name)), ...(shape?.chart ? [] : this.dateMarks(date, still))];
        }),
    };
  }

  /** Draws with another size, or with other dots, than the page has, and puts everything back. */
  private drawnAs<T>(scene: Partial<Scene>, draw: () => T): T {
    const page = Object.fromEntries(Object.keys(scene).map((key) => [key, this[key as keyof this]]));
    Object.assign(this, scene);
    try {
      return draw();
    } finally {
      Object.assign(this, page);
    }
  }

  private stillOf({ only, rest = true, names = false }: StillOptions): Still {
    const ids = this.dots.map((d) => d.node.id);
    return { has: (i) => !only || only.has(ids[i]!), part: !!only, rest, names };
  }

  private sheet({ title, clear }: StillOptions) {
    return { title, ...this.size, ...(!clear && { background: css(this.palette.surface) }), font: this.palette.font };
  }

  /** A picture as large as its dots need. */
  private pageFor(goals: Place[], { rest, has, names }: Still): Pick<Scene, 'size' | 'view'> {
    const chart = this.shape?.chart;
    if (chart) {
      const inset = { left: 160, right: 14, top: 30, bottom: 14 };
      const k = (1600 - inset.left - inset.right) / chart.width;
      return { size: { width: 1600, height: Math.round(chart.lanes.at(-1)!.bottom * k + inset.top + inset.bottom) }, view: { k, x: inset.left, y: inset.top } };
    }
    const points = this.shape?.ink?.corners ?? goals.filter((_, i) => rest || has(i));
    // Names need room beside the outermost dots, and more dots need more room.
    const beside = names ? 140 : 60;
    const inset = { left: beside, right: beside, top: names ? 80 : 60, bottom: 60 };
    const size = stageFor(points, Math.max(1200, Math.min(3600, Math.sqrt(this.shape?.ink ? goals.length : points.length) * 120)), inset, 4.5);
    return { size, view: fitInside(points, size, inset, 4.5) };
  }

  /** A video has one size, so the dots have to fit in it. Under them there is room for the date. */
  private filmView(points: Place[]): View {
    const chart = this.shape?.chart;
    if (chart) return fitInside(cornersOf(chart), FILM_SIZE, { left: 200, right: 60, top: 64, bottom: 40 }, 4.5);
    return fitInside(this.shape?.ink?.corners ?? points, FILM_SIZE, { left: 90, right: 90, top: 64, bottom: 96 }, 4.5);
  }

  private onSheet(goals: Place[]): Place[] {
    const { k, x, y } = this.view;
    return goals.map((p) => ({ x: p.x * k + x, y: p.y * k + y }));
  }

  private stillMarks(goals: Place[], still: Still): Mark[] {
    const chart = this.shape?.chart;
    return [...(chart ? this.rowMarks(chart) : []), ...this.graphMarks(this.onSheet(goals), still), ...(chart ? this.axisMarks(chart, still) : [])];
  }

  /** The month that a video has reached, and how many chats there were by then. */
  private dateMarks(date: number | undefined, still: Still): Mark[] {
    const { palette, size } = this;
    const chats = this.dots.filter((d, i) => d.node.kind === 'conversation' && d.shown >= 0.5 && still.has(i)).length;
    const text = (words: string, up: number, letters: Letters, strength: number): Mark => ({
      kind: 'text',
      x: 40,
      y: size.height - up,
      text: words,
      ...letters,
      color: css(mix(palette.surface, palette.text, strength)),
      halo: css(palette.surface),
    });
    return [...(date ? [text(monthYear(date), 58, { size: 25, weight: 650 }, 1)] : []), text(plural(chats, 'chat'), 32, { size: 16, weight: 500 }, 0.75)];
  }

  // ------------------------------------------------------------------ colour and light

  private recolour() {
    const { palette, look, graph, dots } = this;
    this.hues = clusterHues(graph, look.colour, this.framed, this.isPicture());
    const dated = dots.filter((d) => d.node.kind === 'conversation').map((d) => d.date).sort((a, b) => a - b);
    const rank = new Map(dated.map((date, i) => [date, i / Math.max(1, dated.length - 1)]));
    for (const dot of dots) {
      if (look.colour === 'age' && dot.node.kind === 'conversation') dot.color = mix(mix(palette.surface, palette.plain, 0.5), palette.accent, rank.get(dot.date)!);
      else dot.color = this.clusterColour(dot.node.cluster) ?? palette.plain;
    }
  }

  private clusterColour(cluster: number): Rgb | undefined {
    const hue = this.hues.get(cluster);
    return hue === undefined ? undefined : this.palette.hues[hue];
  }

  /** The dot whose links are shown because the pointer is on it. Not while picking: then every dot matters. */
  private pointed(): number {
    return this.light.rings || this.isPicture() || this.box ? -1 : this.hover;
  }

  private relight() {
    const { selected, ids } = this.light;
    const chosen = selected === undefined ? undefined : this.index.get(selected);
    if (chosen !== undefined) this.lit = new Set([chosen, ...this.links[chosen]!]);
    else if (ids) this.lit = new Set([...ids].map((id) => this.index.get(id)).filter((i) => i !== undefined));
    else this.lit = undefined;
  }

  // ------------------------------------------------------------------ moving

  private places(): Place[] {
    return this.dots.map((_, i) => ({ x: this.forces.x[i]!, y: this.forces.y[i]! }));
  }

  /** An art form, and not a chart. */
  private isPicture(): boolean {
    return !!this.shape && !this.shape.chart;
  }

  /** The names of the rows of a chart stand in a column of their own. */
  private readonly nameColumn = () => (this.size.width < 560 ? 112 : 160);

  /** The view of everything: where the dots are, or will be once they have formed a shape. */
  private whole(): View {
    const chart = this.shape?.chart;
    if (!chart) return fitView(this.shape?.ink?.corners ?? this.shape?.places ?? this.places(), this.size);
    const view = fitInside(cornersOf(chart), this.size, { left: this.nameColumn(), right: 14, top: 30, bottom: 56 });
    // From the top, like a page.
    return { ...view, y: 30 };
  }

  private keepPlaces() {
    if (this.shape || this.framed) return;
    this.dots.forEach((d, i) => remembered.set(d.node.id, { x: this.forces.x[i]!, y: this.forces.y[i]! }));
  }

  private resize() {
    const el = this.canvas.parentElement;
    if (!el) return;
    this.size = { width: Math.max(200, el.clientWidth), height: Math.max(160, el.clientHeight) };
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.size.width * dpr);
    this.canvas.height = Math.round(this.size.height * dpr);
    this.aim ??= 'all';
    if (this.aim === 'all') this.view = this.whole();
    this.wake();
  }

  /** The person has taken over, so the map stops moving by itself. */
  private free() {
    if (this.aim) this.aim = undefined;
    this.before = undefined;
  }

  private wake() {
    if (!this.ctx) return;
    this.canvas.dataset.settled = 'false';
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number) => {
    this.frame = 0;
    const calm = this.calm.matches;
    let moving = this.forces.step();
    if (calm) for (const end = performance.now() + 10; moving && performance.now() < end; ) moving = this.forces.step();
    const looking = this.moveView(calm);
    const shading = this.shade(calm);
    const playing = this.playOn(now);
    this.paint();
    // Names that fade in may have asked for the next frame already. A second one would double the work each time.
    if (moving || looking || shading || playing) this.wake();
    if (!this.frame) this.canvas.dataset.settled = 'true';
  };

  /** Moves the view a part of the way. True while there is some way to go. */
  private moveView(calm: boolean): boolean {
    if (!this.aim) return false;
    const whole = this.whole();
    const lit = this.lit ?? new Set<number>();
    const target =
      this.aim === 'all' ? whole : this.aim === 'lit' ? (lit.size ? viewOn([...lit].map((i) => ({ x: this.forces.x[i]!, y: this.forces.y[i]! })), this.size, whole) : whole) : this.aim;
    const near = Math.abs(Math.log(target.k / this.view.k)) < 0.002 && Math.hypot(target.x - this.view.x, target.y - this.view.y) < 0.5;
    this.view = near || calm ? target : between(this.view, target, 0.16, this.size);
    if (near && typeof this.aim === 'object') this.aim = undefined;
    return !near && !calm;
  }

  private shade(calm: boolean): boolean {
    let changing = false;
    const ease = (from: number, to: number, rate: number) => {
      if (calm || Math.abs(to - from) < 0.02) return to;
      changing = true;
      return from + (to - from) * rate;
    };
    const pointed = this.pointed();
    const lit = this.lit ?? (pointed >= 0 ? new Set([pointed, ...this.links[pointed]!]) : undefined);
    this.quiet = ease(this.quiet, lit ? 1 : 0, 0.22);
    this.dots.forEach((dot, i) => (dot.shade = ease(dot.shade, !lit || lit.has(i) ? 1 : 0, 0.22)));
    return changing;
  }

  private playOn(now: number): boolean {
    const { history } = this;
    if (!history) return false;
    const time = now - history.start;
    const date = this.playTo(history.order, time);
    if (time > PLAY_TIME + GROW_TIME) {
      this.history = undefined;
      this.events.played?.(undefined);
      return false;
    }
    const month = date ? monthYear(date) : undefined;
    if (date && month !== history.month) {
      history.month = month;
      this.events.played?.(date);
    }
    return true;
  }

  private oldestFirst(): number[] {
    return this.dots.map((_, i) => i).sort((a, b) => this.dots[a]!.date - this.dots[b]!.date);
  }

  /** Shows the history as it is this many milliseconds after its start. Returns the date it has reached. */
  private playTo(order: readonly number[], time: number): number | undefined {
    order.forEach((i, turn) => (this.dots[i]!.shown = grown(turn, order.length, time)));
    const reached = Math.floor((Math.max(0, time) / PLAY_TIME) * order.length);
    return this.dots[order[Math.min(reached, order.length - 1)] ?? -1]?.date;
  }

  // ------------------------------------------------------------------ drawing

  private at(i: number): Place {
    return { x: this.forces.x[i]! * this.view.k + this.view.x, y: this.forces.y[i]! * this.view.k + this.view.y };
  }

  private radius(i: number): number {
    const dot = this.dots[i]!;
    if (this.shape) return Math.max(1.8, Math.min(11, this.shape.gap * this.view.k * (0.27 + 0.13 * Math.min(1, dot.base / 9)))) * this.look.dots * dot.shown;
    return Math.max(2, Math.min(24, dot.base * this.look.dots * this.view.k ** 0.5)) * dot.shown;
  }

  private paint() {
    const { ctx, canvas, size } = this;
    if (!ctx) return;
    const dpr = canvas.width / size.width;
    const chart = this.shape?.chart;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    const marks = [
      ...(chart ? this.rowMarks(chart) : []),
      ...this.graphMarks(this.dots.map((_, i) => this.at(i))),
      ...(chart ? this.axisMarks(chart) : []),
      ...this.nameMarks(),
    ];
    paintMarks(ctx, marks, this.palette.font);
    this.paintTools(ctx);
  }

  /** Links and dots. On the page, what is selected or pointed at stands out. In a file, `still` says what does. */
  private graphMarks(spots: Place[], still?: Still): Mark[] {
    const { palette, dots } = this;
    const quiet = still ? +still.part : this.quiet;
    const drawn = (i: number) => dots[i]!.shown >= 0.5 && (!still || still.rest || still.has(i));
    const marks: Mark[] = this.shape ? this.inkMarks(this.shape) : this.frameMarks(spots, quiet, drawn);

    // Links: all in one go, then the ones that matter now.
    const selected = this.light.selected === undefined ? -1 : (this.index.get(this.light.selected) ?? -1);
    const chosen = still ? (still.part && selected >= 0 && still.has(selected) ? selected : -1) : selected >= 0 || this.lit ? selected : this.pointed();
    const width = Math.max(0.5, Math.min(1.5, this.view.k ** 0.5)) * this.look.lines;
    const crowd = Math.max(0.5, Math.min(1, 34 / Math.sqrt(this.lines.length + 1)));
    const draw = (lines: Line[], color: Rgb, opacity: number, lineWidth: number) => {
      if (opacity < 0.01) return;
      const ends = lines.flatMap(({ a, b }) => (drawn(a) && drawn(b) ? [spots[a]!.x, spots[a]!.y, spots[b]!.x, spots[b]!.y] : []));
      if (ends.length) marks.push({ kind: 'lines', ends, color: css(color), width: lineWidth, opacity });
    };
    const mine = this.lines.filter((l) => chosen >= 0 && !this.isPicture() && (l.a === chosen || l.b === chosen));
    const own = this.lines.filter((l) => l.edge.kind === 'link');
    if (!this.shape || (this.isPicture() && this.shapeLines)) {
      // Without the grey dots there is nothing for the links to stay behind.
      const back = still && !still.rest ? 0 : quiet;
      draw(this.lines, palette.line, crowd * (this.shape ? 0.4 : 1 - 0.78 * back), width);
      draw(own, mix(palette.line, palette.accent, 0.65), 1 - 0.7 * back, width * 1.7);
      // Links inside a topic or a list stay as clear as they were.
      const inside = still?.part ? still.has : (i: number) => !!this.lit?.has(i);
      if (chosen < 0 && back > 0.02 && (still || this.lit)) draw(this.lines.filter((l) => inside(l.a) && inside(l.b)), palette.line, crowd * back * (this.shape ? 0.4 : 1), width);
    }
    for (const line of mine) draw([line], palette.accent, (0.5 + line.edge.weight * 0.4) * quiet, (1.1 + line.edge.weight * 1.2) * this.look.lines);

    // Dots of one colour in one go. The ones that matter come last, so they are on top.
    const spot = (i: number, r: number): Spot => {
      const { kind, label } = dots[i]!.node;
      // Chats are dots, projects squares and tags diamonds. In a picture every dot is round.
      const shape = this.shape || kind === 'conversation' ? undefined : kind === 'project' ? 'square' : 'diamond';
      return { ...spots[i]!, r, ...(shape && { shape }), ...(still?.names && still.has(i) && { label }) };
    };
    const buckets = new Map<string, { step: number; color: string; members: number[] }>();
    dots.forEach((dot, i) => {
      if (dot.shown < 0.02 || (still && !still.rest && !still.has(i))) return;
      const step = still ? (still.has(i) ? 8 : 0) : Math.round(dot.shade * 8);
      const color = css(mix(palette.quiet, dot.color, step / 8));
      const bucket = buckets.get(`${step} ${color}`);
      if (bucket) bucket.members.push(i);
      else buckets.set(`${step} ${color}`, { step, color, members: [i] });
    });
    for (const { step, color, members } of [...buckets.values()].sort((a, b) => a.step - b.step)) {
      const small = step === 0 ? 0.8 : 1;
      // A thin edge in the colour of the page keeps a dot apart from the lines and dots it covers.
      if (quiet > 0.5 && step === 8) marks.push({ kind: 'spots', spots: members.map((i) => ({ ...spot(i, this.radius(i) + 1.5), label: undefined })), color: css(palette.surface) });
      marks.push({ kind: 'spots', spots: members.map((i) => spot(i, this.radius(i) * small)), color });
    }
    const ring = (i: number, color: Rgb, gap: number, line: number) => marks.push({ kind: 'spots', spots: [spot(i, this.radius(i) + gap)], color: css(color), ring: line });
    if (chosen >= 0 && (!this.isPicture() || chosen === selected)) {
      marks.push({ kind: 'spots', spots: [spot(chosen, this.radius(chosen))], color: css(mix(dots[chosen]!.color, palette.accent, quiet)) });
      if (!still && this.light.selected !== undefined) ring(chosen, palette.accent, 4, 2);
    }
    if (still) return marks;
    if (this.hover >= 0 && this.hover !== chosen) ring(this.hover, palette.text, 3, 1.5);
    for (const id of this.light.rings ?? []) {
      const i = this.index.get(id);
      if (i !== undefined) ring(i, palette.accent, 3.5, 2);
    }
    return marks;
  }

  /** What someone drew, faintly, so that it can be read however few dots there are. */
  private inkMarks({ ink }: Shape): Mark[] {
    const { k, x, y } = this.view;
    const color = css(mix(this.palette.surface, this.palette.text, 0.1));
    return (ink?.marks ?? []).map((mark) => ({ ...movedMark(mark, k, x, y), color }));
  }

  /** A soft patch behind each group that someone made, and behind each app when the chats are sorted by app. */
  private frameMarks(spots: Place[], quiet: number, drawn: (i: number) => boolean): Mark[] {
    return this.graph.clusters.flatMap((cluster): Mark[] => {
      if (!cluster.own && !this.framed) return [];
      const corners = around(this.dots.flatMap((d, i) => (d.node.cluster === cluster.index && drawn(i) ? [spots[i]!] : [])));
      if (!corners.length) return [];
      const color = css(mix(this.palette.surface, this.clusterColour(cluster.index) ?? this.palette.plain, 0.15 - 0.08 * quiet));
      return [{ kind: 'area', corners, color, edge: this.frameEdge() }];
    });
  }

  private readonly frameEdge = () => Math.max(12, 20 * this.view.k ** 0.5);

  /** Hairlines between the rows of a chart and at its dates. */
  private rowMarks({ lanes, ticks, width }: Chart): Mark[] {
    const { view, palette } = this;
    const [left, right] = [view.x, width * view.k + view.x];
    const [top, bottom] = [view.y, lanes.at(-1)!.bottom * view.k + view.y];
    const sharp = (at: number) => Math.round(at) + 0.5;
    const ends = [
      ...[...ticks.map((tick) => tick.x), width].flatMap((x) => [sharp(x * view.k + view.x), top, sharp(x * view.k + view.x), bottom]),
      ...lanes.flatMap((lane) => [left, sharp(lane.bottom * view.k + view.y), right, sharp(lane.bottom * view.k + view.y)]),
    ];
    return [{ kind: 'lines', ends, color: css(mix(palette.surface, palette.line, 0.4)), width: 1 }];
  }

  /** The names of the rows and the dates stay at the edge while the map moves under them. */
  private axisMarks({ lanes, ticks }: Chart, still?: Still): Mark[] {
    const { view, size, palette } = this;
    const column = this.nameColumn();
    const surface = css(palette.surface);
    // In a file the names stand right beside the chart, wherever it is.
    const edge = still ? view.x - column : 0;
    // In a file nothing moves under them.
    const marks: Mark[] = still
      ? []
      : [
          { kind: 'box', x: 0, y: 0, width: column, height: size.height, color: surface },
          { kind: 'box', x: 0, y: 0, width: size.width, height: 28, color: surface },
        ];
    const row = { size: 12.5, weight: 550 };
    for (const lane of lanes) {
      const [top, bottom] = [lane.top * view.k + view.y, lane.bottom * view.k + view.y];
      const y = (Math.max(28, top) + Math.min(size.height, bottom)) / 2;
      if (bottom < 36 || y < 34 || y > size.height - 6) continue;
      const text = shortenTo(lane.label, column - 34, (t) => this.measure(t, row));
      marks.push({ kind: 'spots', spots: [{ x: edge + 16, y, r: 4 }], color: css(this.clusterColour(lane.cluster) ?? palette.plain) }, { kind: 'text', x: edge + 27, y, text, ...row, color: css(palette.text) });
    }
    const date = { size: 12, weight: 450 };
    const widths = ticks.map((tick) => this.measure(tick.label, date));
    // Every date, or every second or third one, so that the steps stay even.
    const apart = ticks.length > 1 ? (ticks[1]!.x - ticks[0]!.x) * view.k : Infinity;
    const step = Math.ceil((Math.max(...widths.slice(1), 0) + 12) / apart);
    let free = edge + column;
    for (let i = 0; i < ticks.length; i += step) {
      const x = ticks[i]!.x * view.k + view.x + 5;
      if (x < free || x + widths[i]! > size.width) continue;
      marks.push({ kind: 'text', x, y: still ? view.y - 15 : 15, text: ticks[i]!.label, ...date, color: css(mix(palette.surface, palette.text, 0.75)) });
      free = x + widths[i]! + 8;
    }
    return marks;
  }

  private readonly measure = (text: string, { size, weight }: Letters) => textWidth(text, size, weight, this.palette.font);

  private nameMarks(): Mark[] {
    const { palette, dots, size, view, look } = this;
    const most = size.width < 480 ? 24 : 40;
    const chosen = this.light.selected === undefined ? -1 : (this.index.get(this.light.selected) ?? -1);
    const wanted = (i: number, letters: Letters): Wanted => {
      const r = this.radius(i);
      return { id: dots[i]!.node.id, ...this.at(i), width: this.measure(shorten(dots[i]!.node.label, most), letters), gap: r + 8 };
    };
    const show = new Map<string, Name>();
    const add = (placed: Placed[], letters: (id: string) => Letters, alpha: (id: string) => number, color: Rgb) => {
      for (const at of placed) show.set(at.id, { at, ...letters(at.id), alpha: alpha(at.id), color, text: shorten(dots[this.index.get(at.id)!]!.node.label, most) });
    };

    const focus = chosen >= 0 ? chosen : this.lit ? -1 : this.pointed();
    if (this.isPicture()) {
      // A picture has no names, except the one you point at.
    } else if (focus >= 0) {
      const near = this.links[focus]!.slice(0, chosen >= 0 ? 60 : 14);
      const main = dots[focus]!.node.id;
      const from = this.at(focus);
      const lines = near.flatMap((i) => {
        const to = this.at(i);
        return Array.from({ length: 22 }, (_, s) => ({ x: from.x + ((to.x - from.x) * (s + 1)) / 24, y: from.y + ((to.y - from.y) * (s + 1)) / 24 }));
      });
      const list = [wanted(focus, STRONG), ...near.map((i) => wanted(i, NORMAL))];
      const obstacles = [focus, ...near].map((i) => ({ id: dots[i]!.node.id, ...this.at(i), r: this.radius(i) }));
      add(placeNames(list, obstacles, size, lines), (id) => (id === main ? STRONG : NORMAL), () => 1, palette.text);
      this.nameTopics(show);
    } else {
      // Names come in as you zoom in, the best connected chats first. By then the topics have lost theirs.
      const taken = this.nameTopics(show);
      const said = new Set([...show.values()].map((s) => s.text));
      const candidates = (this.lit ? [...this.lit] : dots.map((_, i) => i))
        .filter((i) => {
          const near = (!!this.lit && this.lit.size <= 40) || view.k * (0.7 + dots[i]!.base / 14) * look.names > 1.35;
          if (!near || said.has(dots[i]!.node.label)) return false;
          const p = this.at(i);
          return p.x > -60 && p.x < size.width + 60 && p.y > -20 && p.y < size.height + 20;
        })
        .sort((a, b) => dots[b]!.base - dots[a]!.base || a - b)
        .slice(0, 160);
      const inTheWay = dots.map((_, i) => ({ ...this.at(i), r: this.radius(i) }));
      add(namesInTheClear(candidates.map((i) => wanted(i, NORMAL)), inTheWay, size, taken), () => NORMAL, (id) => dots[this.index.get(id)!]!.shown, mix(palette.surface, palette.text, 0.82));
    }
    if (this.hover >= 0 && (this.isPicture() || this.hover !== focus)) {
      const [at] = placeNames([wanted(this.hover, STRONG)], [], size);
      if (at) add([at], () => STRONG, () => 1, palette.text);
    }

    // Names fade in and out instead of jumping.
    const shades = new Map<string, number>();
    for (const [id, { alpha }] of show) shades.set(id, this.calm.matches ? alpha : (this.nameShade.get(id) ?? 0) + (alpha - (this.nameShade.get(id) ?? 0)) * 0.25);
    if ([...shades].some(([id, shade]) => Math.abs(show.get(id)!.alpha - shade) > 0.03)) this.wake();
    this.nameShade = shades;
    return [...show].map(([id, name]) => this.nameMark(name, shades.get(id)!));
  }

  private nameMark({ text, at, size, weight, color }: Name, opacity = 1): Mark {
    return { kind: 'text', x: at.left, y: at.y, text, size, weight, color: css(color), halo: css(this.palette.surface), opacity };
  }

  /** From far away the topics have names, as on a map of cities. Your own groups always do. Returns the space they take. */
  private nameTopics(show: Map<string, Name>) {
    const { graph, view, size } = this;
    const far = view.k * this.look.names < 1.2;
    const topics = graph.clusters.filter((c) => c.own || this.framed || (this.look.topicNames && far && c.conversations >= 3)).sort((a, b) => +!!b.own - +!!a.own || b.size - a.size).slice(0, 24);
    const boxes = [...show.values()].map((s) => ({ left: s.at.left, right: s.at.left + this.measure(s.text, s), y: s.at.y }));
    if (this.shape || !topics.length) return boxes;
    const spread = this.spreadOf(topics, (i) => this.at(i));
    for (const topic of topics) {
      const sum = spread.get(topic.index);
      if (!sum || sum.x < 0 || sum.x > size.width || sum.y < 0 || sum.y > size.height) continue;
      const framed = topic.own || this.framed;
      const text = shorten(framed ? topic.label : clusterTitle(topic), 30);
      const width = this.measure(text, TOPIC);
      const left = Math.max(4, Math.min(size.width - width - 4, sum.x - width / 2));
      // Above a group, and above a topic too small to write across.
      const above = framed ? this.frameEdge() + 11 : 19;
      const y = framed || topic.size < WRITTEN_ACROSS || sum.bottom - sum.top < 90 ? Math.max(12, sum.top - above) : sum.y;
      if (boxes.some((b) => left < b.right + 8 && left + width + 8 > b.left && Math.abs(b.y - y) < 19)) continue;
      boxes.push({ left, right: left + width, y });
      show.set(`topic ${topic.index}`, { text, ...TOPIC, at: { id: '', left, y }, alpha: 1 - 0.75 * this.quiet, color: this.topicColour(topic.index) });
    }
    return boxes;
  }

  private topicColour(cluster: number): Rgb {
    return mix(this.palette.text, this.clusterColour(cluster) ?? this.palette.text, 0.55);
  }

  /** The middle, top and bottom of some topics on the stage. */
  private spreadOf(topics: readonly { index: number }[], at: (i: number) => Place) {
    const spread = new Map(topics.map((c) => [c.index, { x: 0, y: 0, n: 0, top: Infinity, bottom: -Infinity }]));
    this.dots.forEach((d, i) => {
      const sum = spread.get(d.node.cluster);
      if (!sum || d.shown < 0.5) return;
      const p = at(i);
      sum.x += p.x;
      sum.y += p.y;
      sum.n++;
      sum.top = Math.min(sum.top, p.y);
      sum.bottom = Math.max(sum.bottom, p.y);
    });
    return new Map([...spread].flatMap(([index, { x, y, n, top, bottom }]) => (n ? [[index, { x: x / n, y: y / n, top, bottom }] as const] : [])));
  }

  /** As many names as fit in a file: the topics above their dots, then the best connected chats. The rows of a chart have theirs. */
  private stillNames(goals: Place[], still: Still, chats: boolean, most?: number): StillName[] {
    if (!still.names || this.shape?.chart) return [];
    const spots = this.onSheet(goals);
    const topics = still.part ? [] : this.stillTopics(spots, most);
    return chats ? [...topics, ...this.stillChats(spots, still, topics)] : topics;
  }

  /** In a video a name comes with the dots it belongs to. */
  private comingName(name: StillName): Mark[] {
    const there = name.of.reduce((sum, i) => sum + this.dots[i]!.shown, 0) / Math.min(3, name.of.length);
    return there > 0.02 ? [this.nameMark(name, Math.min(1, there))] : [];
  }

  private stillTopics(spots: Place[], most?: number): StillName[] {
    const { graph, size, dots } = this;
    const names: StillName[] = [];
    const topics = graph.clusters
      .filter((c) => c.own || this.framed || (this.look.topicNames && c.conversations >= 3))
      .sort((a, b) => +!!b.own - +!!a.own || b.size - a.size)
      .slice(0, most);
    const spread = this.spreadOf(topics, (i) => spots[i]!);
    const large = { size: 17, weight: 650 };
    for (const topic of topics) {
      const sum = spread.get(topic.index);
      if (!sum) continue;
      const framed = topic.own || this.framed;
      const text = shorten(clusterTitle(topic), 34);
      const width = this.measure(text, large);
      const left = Math.max(8, Math.min(size.width - width - 8, sum.x - width / 2));
      const y = Math.max(16, sum.top - (framed ? this.frameEdge() + 14 : 24));
      if (names.some((n) => left < this.rightOf(n) + 10 && left + width + 10 > n.at.left && Math.abs(n.at.y - y) < 26)) continue;
      const of = dots.flatMap((d, i) => (d.node.cluster === topic.index ? [i] : []));
      names.push({ text, ...large, at: { id: '', left, y }, alpha: 1, color: this.topicColour(topic.index), of });
    }
    return names;
  }

  private readonly rightOf = (name: Name) => name.at.left + this.measure(name.text, name);

  private stillChats(spots: Place[], still: Still, topics: StillName[]): StillName[] {
    const { size, dots, palette } = this;
    const taken = topics.map((name) => ({ left: name.at.left, right: this.rightOf(name), y: name.at.y }));
    const wanted = dots
      .map((_, i) => i)
      .filter((i) => still.has(i))
      .sort((a, b) => dots[b]!.base - dots[a]!.base || a - b)
      .map((i): Wanted => ({ id: dots[i]!.node.id, ...spots[i]!, width: this.measure(shorten(dots[i]!.node.label, 40), NORMAL), gap: this.radius(i) + 11 }));
    const covered = dots.flatMap((_, i) => (still.rest || still.has(i) ? [{ ...spots[i]!, r: this.radius(i) }] : []));
    return namesInTheClear(wanted, covered, size, taken).map((at) => {
      const i = this.index.get(at.id)!;
      return { text: shorten(dots[i]!.node.label, 40), ...NORMAL, at, alpha: 1, color: mix(palette.surface, palette.text, 0.85), of: [i] };
    });
  }

  private paintTools(ctx: CanvasRenderingContext2D) {
    ctx.strokeStyle = css(this.palette.accent);
    if (this.box) {
      const { from, to } = this.box;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(from.x, from.y, to.x - from.x, to.y - from.y);
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = css(this.palette.accent);
      ctx.fillRect(from.x, from.y, to.x - from.x, to.y - from.y);
      ctx.globalAlpha = 1;
    }
  }

  // ------------------------------------------------------------------ pointer and keys

  private find(p: Place): number {
    let [best, found] = [Infinity, -1];
    this.dots.forEach((dot, i) => {
      if (dot.shown < 0.5) return;
      const at = this.at(i);
      const distance = Math.hypot(at.x - p.x, at.y - p.y);
      if (distance > Math.max(9, this.radius(i) + 4)) return;
      // What is lit lies on top of the grey dots.
      const rank = distance - (this.lit?.has(i) ? 1000 : 0);
      if (rank < best) [best, found] = [rank, i];
    });
    return found;
  }

  private setHover(i: number) {
    if (i === this.hover) return;
    this.hover = i;
    this.canvas.style.cursor = i >= 0 ? 'pointer' : '';
    this.wake();
  }

  /** Puts a ring around a dot, as when its name in the list is pointed at. */
  point(id: string | undefined) {
    this.setHover(id === undefined ? -1 : (this.index.get(id) ?? -1));
  }

  private listen() {
    const { canvas } = this;
    const on = <K extends keyof HTMLElementEventMap>(type: K, run: (e: HTMLElementEventMap[K]) => void, passive = true) =>
      canvas.addEventListener(type, run, { signal: this.watch.signal, passive });
    const where = (e: MouseEvent): Place => {
      const box = canvas.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    const fingers = new Map<number, Place>();
    let press: { at: Place; dot: number; moved: boolean; more: boolean } | undefined;
    /** The last click. The map moves after it, so a second one counts for the same dot. */
    let last = { time: 0, dot: -1, at: { x: 0, y: 0 } };

    on('pointerdown', (e) => {
      if (e.button !== 0) return;
      const p = where(e);
      fingers.set(e.pointerId, p);
      canvas.setPointerCapture(e.pointerId);
      if (fingers.size > 1) {
        press = undefined;
        this.forces.release();
        return;
      }
      press = { at: p, dot: this.find(p), moved: false, more: e.shiftKey || e.metaKey || e.ctrlKey };
    });
    on('pointermove', (e) => {
      const p = where(e);
      const previous = fingers.get(e.pointerId);
      if (previous && fingers.size === 2) {
        const other = [...fingers].find(([id]) => id !== e.pointerId)![1];
        const apart = (a: Place) => Math.hypot(a.x - other.x, a.y - other.y) || 1;
        this.free();
        this.view = zoomAt(this.view, apart(p) / apart(previous), other);
        fingers.set(e.pointerId, p);
        this.wake();
        return;
      }
      if (previous) fingers.set(e.pointerId, p);
      if (!press) {
        if (e.pointerType !== 'touch') this.setHover(this.find(p));
        return;
      }
      if (!press.moved && Math.hypot(p.x - press.at.x, p.y - press.at.y) < 4) return;
      press.moved = true;
      if (press.more && !this.still) this.box = { from: press.at, to: p };
      else if (press.dot >= 0) {
        if (this.aim === 'all') this.free();
        this.forces.hold(press.dot, (p.x - this.view.x) / this.view.k, (p.y - this.view.y) / this.view.k);
      } else if (previous) {
        this.free();
        this.view = { ...this.view, x: this.view.x + p.x - previous.x, y: this.view.y + p.y - previous.y };
      }
      this.wake();
    });
    const lift = (e: PointerEvent, cancelled: boolean) => {
      fingers.delete(e.pointerId);
      this.forces.release();
      const { box } = this;
      this.box = undefined;
      const done = press;
      press = undefined;
      this.wake();
      if (cancelled) return;
      if (box) {
        const [left, right] = [Math.min(box.from.x, box.to.x), Math.max(box.from.x, box.to.x)];
        const [top, bottom] = [Math.min(box.from.y, box.to.y), Math.max(box.from.y, box.to.y)];
        const inside = this.dots.flatMap((d, i) => {
          const p = this.at(i);
          return p.x >= left && p.x <= right && p.y >= top && p.y <= bottom ? [d.node.id] : [];
        });
        return this.events.box?.(inside);
      }
      if (!done || done.moved) return;
      if (last.dot >= 0 && e.timeStamp - last.time < 400 && Math.hypot(done.at.x - last.at.x, done.at.y - last.at.y) < 8) {
        const { id } = this.dots[last.dot]!.node;
        last.dot = -1;
        return this.events.open?.(id);
      }
      last = { time: e.timeStamp, dot: done.dot, at: done.at };
      this.events.click?.(this.dots[done.dot]?.node.id, done.more);
    };
    on('pointerup', (e) => lift(e, false));
    on('pointercancel', (e) => lift(e, true));
    on('pointerleave', () => this.setHover(-1));
    if (this.still) return;
    on(
      'wheel',
      (e) => {
        e.preventDefault();
        this.free();
        this.view = zoomAt(this.view, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), where(e));
        this.wake();
      },
      false,
    );
    on(
      'keydown',
      (e) => {
        const move = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
        if (move) {
          e.preventDefault();
          this.free();
          this.view = { ...this.view, x: this.view.x + move[0]!, y: this.view.y + move[1]! };
          this.wake();
        } else if (e.key === '+' || e.key === '=') this.zoom(1.3);
        else if (e.key === '-') this.zoom(1 / 1.3);
        else if (e.key === '0') this.fit();
      },
      false,
    );
  }
}
