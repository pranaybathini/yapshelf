import { renderCanvas } from './canvas';
import { renderCsv, renderGraphml, renderJson } from './data';
import { renderDrawio } from './drawio';
import { renderExcalidraw } from './excalidraw';
import { MERMAID_LETTERS, MERMAID_LINKS, renderMermaid } from './mermaid';
import type { Diagram, DiagramFormat } from './types';

export * from './build';
export { csvFile } from './data';
export * from './types';
export { xmlText } from './xml';

const WRITERS: Record<DiagramFormat, (diagram: Diagram) => string> = {
  drawio: renderDrawio,
  excalidraw: renderExcalidraw,
  canvas: renderCanvas,
  mermaid: renderMermaid,
  graphml: renderGraphml,
  csv: renderCsv,
  json: renderJson,
};

/** The text of the file. */
export const renderDiagram = (diagram: Diagram, format: DiagramFormat): string => WRITERS[format](diagram);

/** Why a program would not open this file as it is, in plain words. Nothing when it would. */
export function problemWith(diagram: Diagram, format: DiagramFormat): string | undefined {
  if (format !== 'mermaid') return undefined;
  if (diagram.links.length > MERMAID_LINKS) return `Mermaid draws up to ${MERMAID_LINKS} links and this has ${diagram.links.length}.`;
  if (renderMermaid(diagram).length > MERMAID_LETTERS) return 'This is too large for Mermaid to draw.';
  return undefined;
}
