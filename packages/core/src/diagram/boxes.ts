import { spread } from './spread';
import type { Diagram, DiagramLink, DiagramNode } from './types';
import { wholeCharacters } from './xml';

const WIDTH = 190;
export const LINE_HEIGHT = 18;
const PADDING = 12;
const LETTERS = 24;
const LONGEST = LETTERS * 3;

/** A node with its place, its size and the colours that go with its topic. */
export interface PlacedBox {
  /** Short and safe in every format. */
  id: string;
  node: DiagramNode;
  label: string;
  /** The label as it fits in the box. */
  lines: string[];
  left: number;
  top: number;
  width: number;
  height: number;
  colour?: string;
  fill: string;
  stroke: string;
}

export interface PlacedLink {
  id: string;
  link: DiagramLink;
  from: PlacedBox;
  to: PlacedBox;
  colour: string;
  width: number;
}

export const TEXT_COLOUR = '#1c1c1a';
const LINE_COLOUR = '#a3a3a3';
const OWN_LINE_COLOUR = '#3b6a8f';

/** The colour mixed with a lot of white, for behind text. */
export function tint(colour: string): string {
  const part = (at: number) => Math.round(255 - (255 - parseInt(colour.slice(at, at + 2), 16)) * 0.16);
  return `#${[1, 3, 5].map((at) => part(at).toString(16).padStart(2, '0')).join('')}`;
}

/** One line, without the characters that no text file may have, and not longer than fits in a box. */
export function plainLabel(label: string, longest = LONGEST): string {
  // eslint-disable-next-line no-control-regex
  const line = wholeCharacters(label).replace(/[\u0000-\u001f\u007f\ufffe\uffff]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Untitled';
  const letters = [...line];
  return letters.length > longest ? `${letters.slice(0, longest - 1).join('').trimEnd()}…` : line;
}

const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Extended_Pictographic}]/u;
/** How many normal letters a text is as wide as. */
const lettersIn = (text: string) => [...text].reduce((sum, char) => sum + (WIDE.test(char) ? 2 : 1), 0);

/** Breaks a label between words, and inside a word that is longer than a line. */
function wrap(label: string): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of label.split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (lettersIn(longer) <= LETTERS) {
      line = longer;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const char of word) {
      if (lettersIn(line + char) > LETTERS) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
  }
  return [...lines, line];
}

/** Turns dots into boxes with room for their names, for programs in which you edit a diagram. */
export function placeBoxes({ nodes, links, groups }: Diagram): { boxes: PlacedBox[]; lines: PlacedLink[] } {
  const colours = new Map(groups.map((g) => [g.index, g.colour]));
  const sized = nodes.map((node) => {
    const label = plainLabel(node.label);
    const lines = wrap(label);
    return { node, label, lines, x: node.x, y: node.y, width: WIDTH, height: PADDING * 2 + LINE_HEIGHT * lines.length };
  });
  const places = spread(sized, 18);
  const left = sized.reduce((least, b, i) => Math.min(least, places[i]!.x - b.width / 2), Infinity);
  const top = sized.reduce((least, b, i) => Math.min(least, places[i]!.y - b.height / 2), Infinity);
  const boxes = sized.map(({ node, label, lines, width, height }, i): PlacedBox => {
    const colour = node.group === undefined ? undefined : colours.get(node.group);
    return {
      id: `n${i}`,
      node,
      label,
      lines,
      left: Math.round(places[i]!.x - width / 2 - left),
      top: Math.round(places[i]!.y - height / 2 - top),
      width,
      height,
      ...(colour && { colour }),
      fill: colour ? tint(colour) : '#ffffff',
      stroke: colour ?? '#8a8a8a',
    };
  });
  const byId = new Map(boxes.map((b) => [b.node.id, b]));
  return {
    boxes,
    lines: links.map((link, i) => ({
      id: `l${i}`,
      link,
      from: byId.get(link.a)!,
      to: byId.get(link.b)!,
      colour: link.reason === 'link' ? OWN_LINE_COLOUR : LINE_COLOUR,
      // Between topics, the weight says how many links there are.
      width: link.reason === 'link' ? 2 : link.reason === 'topics' ? Math.round((1 + link.weight * 3) * 10) / 10 : 1,
    })),
  };
}
