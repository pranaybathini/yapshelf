import { LINE_HEIGHT, placeBoxes, TEXT_COLOUR } from './diagram/boxes';
import type { Diagram } from './diagram/types';
import { xmlText } from './diagram/xml';

/**
 * A picture as a list of simple shapes, apart from where it ends up: on the page, in a PNG or in an SVG file.
 * A chart that can say how it is drawn in these shapes can be exported.
 */
export interface Drawing {
  title: string;
  width: number;
  height: number;
  /** Nothing for a transparent picture. */
  background?: string;
  font: string;
  /** The last ones are on top. */
  marks: Mark[];
}

/** A drawing that moves, for a video. Its size and colours stay the same. */
export interface Film extends Omit<Drawing, 'marks'> {
  seconds: number;
  /** What there is to see at this moment. */
  at(second: number): Mark[];
}

export interface Place {
  x: number;
  y: number;
}

export interface Spot extends Place {
  r: number;
  /** A circle, unless it says something else. */
  shape?: 'square' | 'diamond';
  /** A name to show when you point at it. */
  label?: string;
}

/** Colours are like #037c5d, which every program can read. */
export type Mark =
  /** `ends` has four numbers for each line: x and y of one end, then of the other. */
  | { kind: 'lines'; ends: number[]; color: string; width: number; opacity?: number }
  /** With `ring`, only an edge of that width. */
  | { kind: 'spots'; spots: Spot[]; color: string; ring?: number }
  /** A patch with round corners: `edge` is how far it goes around the points. */
  | { kind: 'area'; corners: Place[]; color: string; edge: number }
  | { kind: 'box'; x: number; y: number; width: number; height: number; radius?: number; color?: string; edge?: string; opacity?: number }
  /** `y` is the middle of the letters. `halo` keeps them readable on top of lines. */
  | { kind: 'text'; x: number; y: number; text: string; size: number; weight?: number; color: string; align?: 'start' | 'middle' | 'end'; halo?: string; opacity?: number };

/** From the middle of the letters down to the line they stand on, as a part of their size. */
export const BASELINE = 0.35;
export const HALO = 4;
/** A diamond of the same size looks smaller and a square larger, so they get a little more and less. */
export const DIAMOND = 1.15;
export const SQUARE = 0.88;

const n = (value: number) => String(Math.round(value * 100) / 100);
const see = (opacity: number | undefined) => (opacity === undefined || opacity >= 1 ? '' : ` opacity="${n(opacity)}"`);

function spotSvg({ x, y, r, shape, label }: Spot): string {
  const title = label === undefined ? undefined : `<title>${xmlText(label)}</title>`;
  const element = (name: string, attributes: string) => (title ? `<${name} ${attributes}>${title}</${name}>` : `<${name} ${attributes}/>`);
  if (shape === 'square') return element('rect', `x="${n(x - r * SQUARE)}" y="${n(y - r * SQUARE)}" width="${n(r * SQUARE * 2)}" height="${n(r * SQUARE * 2)}" rx="${n(r * 0.35)}"`);
  if (shape === 'diamond') {
    const far = r * DIAMOND;
    return element('path', `d="M${n(x)} ${n(y - far)}L${n(x + far)} ${n(y)}L${n(x)} ${n(y + far)}L${n(x - far)} ${n(y)}Z"`);
  }
  return element('circle', `cx="${n(x)}" cy="${n(y)}" r="${n(r)}"`);
}

function markSvg(mark: Mark): string {
  switch (mark.kind) {
    case 'lines': {
      const lines: string[] = [];
      for (let i = 0; i < mark.ends.length; i += 4) {
        const [x1, y1, x2, y2] = mark.ends.slice(i, i + 4).map(n);
        lines.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
      }
      return `<g stroke="${mark.color}" stroke-width="${n(mark.width)}" stroke-linecap="round"${see(mark.opacity)}>${lines.join('')}</g>`;
    }
    case 'spots':
      return `<g ${mark.ring ? `fill="none" stroke="${mark.color}" stroke-width="${n(mark.ring)}"` : `fill="${mark.color}"`}>${mark.spots.map(spotSvg).join('')}</g>`;
    case 'area':
      return `<path d="M${mark.corners.map((p) => `${n(p.x)} ${n(p.y)}`).join('L')}Z" fill="${mark.color}" stroke="${mark.color}" stroke-width="${n(mark.edge * 2)}" stroke-linejoin="round" stroke-linecap="round"/>`;
    case 'box':
      return `<rect x="${n(mark.x)}" y="${n(mark.y)}" width="${n(mark.width)}" height="${n(mark.height)}" rx="${n(mark.radius ?? 0)}" fill="${mark.color ?? 'none'}"${mark.edge ? ` stroke="${mark.edge}"` : ''}${see(mark.opacity)}/>`;
    case 'text': {
      const at = `x="${n(mark.x)}" y="${n(mark.y + mark.size * BASELINE)}" font-size="${n(mark.size)}" font-weight="${mark.weight ?? 400}" text-anchor="${mark.align ?? 'start'}"${see(mark.opacity)}`;
      const text = xmlText(mark.text);
      // The halo is an element of its own, because not every program can draw the edge of letters behind them.
      const halo = mark.halo ? `<text ${at} fill="none" stroke="${mark.halo}" stroke-width="${HALO}" stroke-linejoin="round">${text}</text>` : '';
      return `${halo}<text ${at} fill="${mark.color}">${text}</text>`;
    }
  }
}

/** An SVG file. Every dot, line and name is an element of its own, so a drawing program can change it. */
export function drawingToSvg({ title, width, height, background, font, marks }: Drawing): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}" height="${n(height)}" viewBox="0 0 ${n(width)} ${n(height)}" font-family="${xmlText(font)}">`,
    `<title>${xmlText(title)}</title>`,
    ...(background ? [`<rect width="${n(width)}" height="${n(height)}" fill="${background}"/>`] : []),
    ...marks.map(markSvg),
    '</svg>',
    '',
  ].join('\n');
}

const MARGIN = 24;

/** The boxes and lines of a diagram, to show what a file will look like. */
export function diagramDrawing(diagram: Diagram, font: string): Drawing {
  const { boxes, lines } = placeBoxes(diagram);
  const middle = (b: (typeof boxes)[number]) => [b.left + b.width / 2 + MARGIN, b.top + b.height / 2 + MARGIN] as const;
  return {
    title: diagram.title,
    width: boxes.reduce((most, b) => Math.max(most, b.left + b.width), 0) + MARGIN * 2,
    height: boxes.reduce((most, b) => Math.max(most, b.top + b.height), 0) + MARGIN * 2,
    background: '#ffffff',
    font,
    marks: [
      ...lines.map((l): Mark => ({ kind: 'lines', ends: [...middle(l.from), ...middle(l.to)], color: l.colour, width: l.width })),
      ...boxes.flatMap((b): Mark[] => {
        const [x, y] = middle(b);
        const top = y - ((b.lines.length - 1) * LINE_HEIGHT) / 2;
        const strong = b.node.kind === 'project' || b.node.kind === 'topic';
        return [
          { kind: 'box', x: b.left + MARGIN, y: b.top + MARGIN, width: b.width, height: b.height, radius: b.node.kind === 'tag' ? b.height / 2 : b.node.kind === 'project' ? 0 : 7, color: b.fill, edge: b.stroke },
          ...b.lines.map((text, i): Mark => ({ kind: 'text', x, y: top + i * LINE_HEIGHT, text, size: 13, weight: strong ? 700 : 400, color: TEXT_COLOUR, align: 'middle' })),
        ];
      }),
    ],
  };
}
