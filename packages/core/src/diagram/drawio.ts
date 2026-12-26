import { placeBoxes, TEXT_COLOUR } from './boxes';
import type { Diagram, DiagramNode } from './types';
import { xmlText } from './xml';

const SHAPES: Record<DiagramNode['kind'], string> = {
  chat: 'rounded=1;arcSize=14',
  project: 'rounded=0;fontStyle=1',
  tag: 'rounded=1;arcSize=50',
  topic: 'rounded=1;arcSize=14;fontStyle=1',
};

/** A file for draw.io. `html=0` in every style, because it shows a label as a web page otherwise. */
export function renderDrawio(diagram: Diagram): string {
  const { boxes, lines } = placeBoxes(diagram);
  const edges = lines.map(({ id, link, from, to, colour, width }) => {
    const style = `html=0;endArrow=none;strokeColor=${colour};strokeWidth=${width};fontSize=11;fontColor=${TEXT_COLOUR};labelBackgroundColor=#ffffff;`;
    return `<mxCell id="${id}" value="${xmlText(link.label ?? '')}" style="${style}" edge="1" parent="1" source="${from.id}" target="${to.id}"><mxGeometry relative="1" as="geometry"/></mxCell>`;
  });
  const vertices = boxes.map((b) => {
    const style = `html=0;whiteSpace=wrap;${SHAPES[b.node.kind]};fillColor=${b.fill};strokeColor=${b.stroke};fontColor=${TEXT_COLOUR};fontSize=13;spacing=6;`;
    return `<mxCell id="${b.id}" value="${xmlText(b.label)}" style="${style}" vertex="1" parent="1"><mxGeometry x="${b.left}" y="${b.top}" width="${b.width}" height="${b.height}" as="geometry"/></mxCell>`;
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<mxfile host="YapShelf"><diagram id="graph" name="${xmlText(diagram.title)}"><mxGraphModel grid="0" page="0" math="0" shadow="0"><root>`,
    '<mxCell id="0"/><mxCell id="1" parent="0"/>',
    ...edges,
    ...vertices,
    '</root></mxGraphModel></diagram></mxfile>',
    '',
  ].join('\n');
}
