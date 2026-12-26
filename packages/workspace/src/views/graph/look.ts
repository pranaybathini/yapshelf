import type { KnowledgeGraph } from '@yapshelf/core/graph';
import { DEFAULT_FORCES, type ForceSettings } from './forces';

/** What decides the colour of a dot. `groups` colours only the groups you made and leaves the rest plain. */
export const COLOURS = ['topics', 'groups', 'age'] as const;
export type ColourBy = (typeof COLOURS)[number];

export const VIEWS = ['map', 'timeline', 'heatmap'] as const;
export type GraphType = (typeof VIEWS)[number];

/** How the graph looks and moves on this device. The numbers multiply the usual size, so 1 is normal. */
export interface GraphLook {
  /** The type of graph you used last. */
  view: GraphType;
  colour: ColourBy;
  dots: number;
  lines: number;
  names: number;
  repel: number;
  distance: number;
  centre: number;
  topicNames: boolean;
}

export const DEFAULT_LOOK: GraphLook = { view: 'map', colour: 'topics', dots: 1, lines: 1, names: 1, repel: 1, distance: 1, centre: 1, topicNames: true };
export const RANGE = { min: 0.3, max: 2.5 } as const;
const KEY = 'yapshelf.graph';

export function forcesOf(look: GraphLook): ForceSettings {
  return {
    repel: DEFAULT_FORCES.repel * look.repel,
    distance: DEFAULT_FORCES.distance * look.distance,
    centre: DEFAULT_FORCES.centre * look.centre,
  };
}

/** The saved look. Anything unreadable falls back to normal. */
export function loadLook(): GraphLook {
  const look = { ...DEFAULT_LOOK };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown> | null;
    for (const key of ['dots', 'lines', 'names', 'repel', 'distance', 'centre'] as const) {
      const value = saved?.[key];
      if (typeof value === 'number' && value >= RANGE.min && value <= RANGE.max) look[key] = value;
    }
    if (VIEWS.includes(saved?.view as GraphType)) look.view = saved!.view as GraphType;
    if (COLOURS.includes(saved?.colour as ColourBy)) look.colour = saved!.colour as ColourBy;
    if (typeof saved?.topicNames === 'boolean') look.topicNames = saved.topicNames;
  } catch {
    // The usual look is fine.
  }
  return look;
}

export function saveLook(look: GraphLook): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch {
    // Kept for this visit only.
  }
}

/** Red, green and blue from 0 to 255. */
export type Rgb = readonly [number, number, number];

export const mix = (from: Rgb, to: Rgb, t: number): Rgb => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t];
/** Written like #037c5d, because every program can read that. */
export const css = (c: Rgb) => `#${c.map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`;

const known = new Map<string, Rgb>();
let swatch: CanvasRenderingContext2D | null | undefined;
/** Any CSS colour as numbers: the canvas already knows how to read them all. */
function rgbOf(color: string): Rgb {
  const seen = known.get(color);
  if (seen) return seen;
  swatch ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  if (!swatch) return [128, 128, 128];
  swatch.clearRect(0, 0, 1, 1);
  swatch.fillStyle = color;
  swatch.fillRect(0, 0, 1, 1);
  const [r, g, b] = swatch.getImageData(0, 0, 1, 1).data;
  const rgb: Rgb = [r!, g!, b!];
  known.set(color, rgb);
  return rgb;
}

/** The chart colours of the theme. Any two of them can be told apart, also by colour-blind people. */
export const HUES = ['sky', 'clay', 'moss', 'plum', 'sand'] as const;

export interface Palette {
  surface: Rgb;
  text: Rgb;
  /** Dots that nothing sets apart. */
  plain: Rgb;
  /** Dots that are not part of what you are looking at. */
  quiet: Rgb;
  line: Rgb;
  accent: Rgb;
  hues: Rgb[];
  font: string;
}

/** The colours of the theme, as they are now. */
export function readPalette(el: HTMLElement): Palette {
  const style = getComputedStyle(el);
  const get = (name: string, fallback: string) => rgbOf(style.getPropertyValue(name).trim() || fallback);
  const surface = get('--ys-surface', '#fff');
  const muted = get('--ys-text-3', '#666');
  return {
    surface,
    text: get('--ys-text', '#222'),
    plain: mix(surface, muted, 0.78),
    quiet: mix(surface, muted, 0.2),
    line: mix(surface, muted, 0.36),
    accent: get('--ys-accent-base', '#2f63ad'),
    hues: HUES.map((hue) => get(`--ys-chart-${hue}`, '#567')),
    font: style.fontFamily,
  };
}

/** A colour for each name. It depends on the name, so it stays when other groups come and go, and repeats as late as it can. */
export function huesFor(names: readonly string[], count: number): number[] {
  const used = new Set<number>();
  return names.map((name) => {
    let hash = 2166136261;
    for (const char of name.toLowerCase()) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    let hue = (hash >>> 0) % count;
    if (used.size === count) used.clear();
    while (used.has(hue)) hue = (hue + 1) % count;
    used.add(hue);
    return hue;
  });
}

/**
 * Which clusters have a colour, as positions in `HUES`: your groups first, then the largest topics. A colour never
 * stands for two topics, so the rest stay plain. Groups and apps are framed and named, so there it may repeat, and
 * in a picture (`all`) the colours are there to look good, so every topic has one.
 */
export function clusterHues({ clusters }: KnowledgeGraph, colour: ColourBy, framed: boolean, all = false): Map<number, number> {
  const own = clusters.filter((c) => framed || c.own);
  const topics = colour === 'topics' ? clusters.filter((c) => !own.includes(c) && c.conversations > 2).slice(0, all ? undefined : Math.max(0, HUES.length - own.length)) : [];
  const named = [...own, ...topics];
  return new Map(huesFor(named.map((c) => c.label), HUES.length).map((hue, i) => [named[i]!.index, hue]));
}

