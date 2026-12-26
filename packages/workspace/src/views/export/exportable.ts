import { csvFile, DIAGRAM_FORMATS, DIAGRAM_INFO, problemWith, renderDiagram, type Diagram, type DiagramFormat } from '@yapshelf/core/diagram/index';
import { diagramDrawing, drawingToSvg, type Drawing, type Film } from '@yapshelf/core/drawing';
import { plural } from '../../format';
import { filmSize } from './film';

/** What someone can choose about a file. */
export interface Choice {
  /** Only what is selected on the page. */
  part: boolean;
  /** Keeps the rest of the picture, in grey. */
  rest: boolean;
  names: boolean;
  /** Without a background. */
  clear: boolean;
  /** One box per topic instead of one per chat. */
  topics: boolean;
}

/**
 * Something on the page that can be saved as a file. A new chart gets every picture format by saying how it is drawn,
 * a video by saying how it is drawn at each moment, a spreadsheet by giving its rows, and the diagram programs by giving
 * its boxes and lines.
 */
export interface Exportable {
  /** Also the name of the file, so it holds nothing from a chat. */
  name: string;
  draw: (choice: Choice) => Drawing;
  /** The same as a video, for something that has a history. */
  film?: (choice: Choice) => Film;
  /** The numbers behind the picture, with a row of headings first. */
  rows?: (choice: Choice) => string[][];
  diagram?: (choice: Choice) => Diagram;
  /** The format to start with, if it is not a PNG. */
  first?: Format;
  /** What is selected on the page, if anything. */
  part?: string;
  /** Whether a picture starts with the names of chats. Nothing when there are none in it. */
  names?: boolean;
  /** What dots are grouped by. */
  groups?: 'topic' | 'provider';
}

export type Format = 'png' | 'svg' | 'mp4' | DiagramFormat;

interface FormatInfo {
  label: string;
  ext: string;
  mime: string;
  summary: string;
  family: 'picture' | 'video' | 'diagram' | 'data';
}

export const FORMATS: Record<Format, FormatInfo> = {
  png: { label: 'PNG', ext: 'png', mime: 'image/png', family: 'picture', summary: 'A picture for slides, documents and messages.' },
  svg: { label: 'SVG', ext: 'svg', mime: 'image/svg+xml', family: 'picture', summary: 'A picture that is sharp at any size. You can edit it in Figma, Illustrator or Inkscape.' },
  mp4: { label: 'MP4', ext: 'mp4', mime: 'video/mp4', family: 'video', summary: 'A video for messages, posts and slides, without sound.' },
  ...DIAGRAM_INFO,
};

export const FAMILIES = { picture: 'Picture', video: 'Video', diagram: 'Diagram to edit', data: 'Data' } as const;

/** More boxes than this are hard to read, so a diagram starts with one per topic. */
export const MANY_BOXES = 150;

export const formatsOf = (source: Exportable): Format[] => ['png', 'svg', ...(source.film ? (['mp4'] as const) : []), ...(source.diagram ? DIAGRAM_FORMATS : source.rows ? (['csv'] as const) : [])];

/** Programs with their own way to place boxes, or none. For the others the window can show what the file looks like. */
const TEXT_ONLY: readonly Format[] = ['mermaid', 'graphml', 'csv', 'json'];

/** What will be in the file: a drawing or a film, which still has to become a PNG or a video, or text. */
export interface Made {
  drawing?: Drawing;
  film?: Film;
  text?: string;
  /** How much is in it. */
  facts?: string;
  problem?: string;
}

export function make(source: Exportable, format: Format, choice: Choice): Made {
  if (format === 'png' || format === 'svg') {
    const drawing = source.draw(choice);
    return { drawing, ...(format === 'svg' && { text: drawingToSvg(drawing) }) };
  }
  if (format === 'mp4') {
    const film = source.film!(choice);
    return { film, facts: `${Math.round(film.seconds)} seconds, ${filmSize(film)}` };
  }
  if (format === 'csv' && source.rows) {
    const rows = source.rows(choice);
    return { text: csvFile(rows), facts: plural(rows.length - 1, 'row') };
  }
  const diagram = source.diagram!(choice);
  const problem = problemWith(diagram, format);
  return {
    text: renderDiagram(diagram, format),
    facts: `${plural(diagram.nodes.length, FORMATS[format].family === 'diagram' ? 'box' : 'dot', FORMATS[format].family === 'diagram' ? 'boxes' : 'dots')}, ${plural(diagram.links.length, 'link')}`,
    ...(!TEXT_ONLY.includes(format) && { drawing: diagramDrawing(diagram, 'sans-serif') }),
    ...(problem && { problem }),
  };
}

export function fileName(source: Exportable, format: Format): string {
  const name = source.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return `yapshelf-${name || 'picture'}.${FORMATS[format].ext}`;
}
