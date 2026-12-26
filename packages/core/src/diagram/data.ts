import { csvCell } from '../exporters/csv';
import { isoDay } from '../periods';
import { REASONS, type Diagram } from './types';
import { xmlText } from './xml';

const round = (n: number, digits: number) => Number(n.toFixed(digits));

/** The facts about a node, by the names they have in the files. */
function factsOf({ nodes, groups }: Diagram) {
  const topics = new Map(groups.map((g) => [g.index, g]));
  return nodes.map((n) => {
    const topic = n.group === undefined ? undefined : topics.get(n.group);
    return { id: n.id, label: n.label, kind: n.kind, topic: topic?.label, app: n.app, date: n.date === undefined ? undefined : isoDay(n.date), colour: topic?.colour, x: round(n.x, 1), y: round(n.y, 1) };
  });
}

export function renderJson(diagram: Diagram): string {
  return JSON.stringify(
    {
      title: diagram.title,
      nodes: factsOf(diagram),
      links: diagram.links.map((l) => ({ from: l.a, to: l.b, reason: REASONS[l.reason], strength: round(l.weight, 3), ...(l.label && { label: l.label }) })),
    },
    null,
    2,
  );
}

const KEYS = { label: 'string', kind: 'string', topic: 'string', app: 'string', date: 'string', colour: 'string', x: 'double', y: 'double' } as const;

export function renderGraphml(diagram: Diagram): string {
  const data = (key: string, value: string | number | undefined) => (value === undefined ? '' : `<data key="${key}">${xmlText(String(value))}</data>`);
  const names = Object.keys(KEYS) as (keyof typeof KEYS)[];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<graphml xmlns="http://graphml.graphdrawing.org/xmlns">',
    ...names.map((name) => `<key id="${name}" for="node" attr.name="${name}" attr.type="${KEYS[name]}"/>`),
    '<key id="reason" for="edge" attr.name="reason" attr.type="string"/>',
    '<key id="weight" for="edge" attr.name="weight" attr.type="double"/>',
    '<graph id="graph" edgedefault="undirected">',
    ...factsOf(diagram).map((n) => `<node id="${xmlText(n.id)}">${names.map((name) => data(name, n[name])).join('')}</node>`),
    ...diagram.links.map((l, i) => `<edge id="e${i}" source="${xmlText(l.a)}" target="${xmlText(l.b)}">${data('reason', REASONS[l.reason])}${data('weight', round(l.weight, 3))}</edge>`),
    '</graph>',
    '</graphml>',
    '',
  ].join('\n');
}

const COLUMNS = ['from', 'from_topic', 'from_app', 'from_date', 'to', 'to_topic', 'to_app', 'to_date', 'reason', 'strength'];

/** Rows for a spreadsheet. With a byte order mark, so that Excel reads accents correctly. */
export const csvFile = (rows: readonly (readonly string[])[]) => `\ufeff${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;

export function renderCsv(diagram: Diagram): string {
  const facts = new Map(factsOf(diagram).map((n) => [n.id, [n.label, n.topic ?? '', n.app ?? '', n.date ?? '']]));
  const linked = new Set(diagram.links.flatMap((l) => [l.a, l.b]));
  return csvFile([
    COLUMNS,
    ...diagram.links.map((l) => [...facts.get(l.a)!, ...facts.get(l.b)!, l.label ?? REASONS[l.reason], String(round(l.weight, 3))]),
    ...diagram.nodes.filter((n) => !linked.has(n.id)).map((n) => [...facts.get(n.id)!, '', '', '', '', '', '']),
  ]);
}
