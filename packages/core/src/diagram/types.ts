/**
 * A graph as boxes and lines, apart from any program that can open it. Every format below is written from this and from
 * nothing else, so a new format is one file with one function, and one line in `index.ts`.
 */
export interface Diagram {
  title: string;
  nodes: DiagramNode[];
  links: DiagramLink[];
  groups: DiagramGroup[];
}

export interface DiagramNode {
  id: string;
  label: string;
  kind: 'chat' | 'project' | 'tag' | 'topic';
  /** The `index` of its group. Nothing when it belongs to none. */
  group?: number;
  /** Where its middle is on the map. Formats with boxes make room around it. */
  x: number;
  y: number;
  app?: string;
  date?: number;
}

export interface DiagramLink {
  a: string;
  b: string;
  reason: 'similar' | 'link' | 'project' | 'tag' | 'topics';
  /** 0 to 1. */
  weight: number;
  label?: string;
}

/** A topic, an app or a group made by hand. */
export interface DiagramGroup {
  index: number;
  label: string;
  /** Like #037c5d. */
  colour?: string;
}

export const DIAGRAM_FORMATS = ['drawio', 'excalidraw', 'canvas', 'mermaid', 'graphml', 'csv', 'json'] as const;
export type DiagramFormat = (typeof DIAGRAM_FORMATS)[number];

export const DIAGRAM_INFO: Record<DiagramFormat, { label: string; ext: string; mime: string; summary: string; family: 'diagram' | 'data' }> = {
  drawio: { label: 'draw.io', ext: 'drawio', mime: 'application/xml', family: 'diagram', summary: 'Boxes and lines you can move and edit in draw.io, also called diagrams.net.' },
  excalidraw: { label: 'Excalidraw', ext: 'excalidraw', mime: 'application/json', family: 'diagram', summary: 'A hand-drawn board. Lines stay attached when you move a box.' },
  canvas: { label: 'Obsidian Canvas', ext: 'canvas', mime: 'application/json', family: 'diagram', summary: 'Put the file in your vault and open it as a canvas.' },
  mermaid: { label: 'Mermaid', ext: 'mmd', mime: 'text/plain;charset=utf-8', family: 'diagram', summary: 'Text that GitHub, Notion and Obsidian draw as a diagram.' },
  graphml: { label: 'GraphML', ext: 'graphml', mime: 'application/xml', family: 'data', summary: 'For graph programs such as Gephi, with places, topics and dates.' },
  csv: { label: 'CSV', ext: 'csv', mime: 'text/csv;charset=utf-8', family: 'data', summary: 'For spreadsheets: one row per link and one for every chat without links.' },
  json: { label: 'JSON', ext: 'json', mime: 'application/json', family: 'data', summary: 'All dots, links and topics, for scripts.' },
};

export const REASONS: Record<DiagramLink['reason'], string> = {
  similar: 'Similar wording',
  link: 'Linked by you',
  project: 'Same project',
  tag: 'Has this tag',
  topics: 'Links between topics',
};
