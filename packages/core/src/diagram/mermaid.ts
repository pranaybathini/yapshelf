import { plainLabel, TEXT_COLOUR, tint } from './boxes';
import type { Diagram, DiagramNode } from './types';

/** What Mermaid draws when nobody changed its settings. */
export const MERMAID_LINKS = 500;
export const MERMAID_LETTERS = 50_000;

/** Letters, digits and a few harmless signs stay. Everything else is written as a number, so it cannot end a box. */
const label = (text: string) => plainLabel(text, 60).replace(/[^\p{L}\p{M}\p{N} .,:?!()'’·…-]/gu, (sign) => `#${sign.codePointAt(0)};`);

const box = (id: string, node: DiagramNode, style: string) => `${id}["${label(node.label)}"]${style}`;

export function renderMermaid({ nodes, links, groups }: Diagram): string {
  const ids = new Map(nodes.map((n, i) => [n.id, `n${i}`]));
  // A topic that is a box itself needs no frame around it.
  const framed = groups.filter((g) => nodes.some((n) => n.group === g.index && n.kind !== 'topic'));
  const inFrame = new Set(framed.map((g) => g.index));
  const coloured = new Set(groups.filter((g) => g.colour).map((g) => g.index));
  const line = (n: DiagramNode) => box(ids.get(n.id)!, n, n.group !== undefined && coloured.has(n.group) ? `:::g${n.group}` : '');
  const styles = groups.flatMap((g) => (g.colour ? [`  classDef g${g.index} fill:${tint(g.colour)},stroke:${g.colour},color:${TEXT_COLOUR}`] : []));
  return [
    'flowchart LR',
    ...framed.flatMap((g) => [`  subgraph s${g.index}["${label(g.label)}"]`, ...nodes.filter((n) => n.group === g.index).map((n) => `    ${line(n)}`), '  end']),
    ...nodes.filter((n) => n.group === undefined || !inFrame.has(n.group)).map((n) => `  ${line(n)}`),
    ...links.map((l) => `  ${ids.get(l.a)} ${l.reason === 'link' ? '===' : '---'} ${l.label ? `|"${label(l.label)}"| ` : ''}${ids.get(l.b)}`),
    ...styles,
    '',
  ].join('\n');
}
