import { drawScene, type Drawing } from '../../src/draw-scene';
import { openScene, sketchArrows } from '../../src/sketches';

interface Shape {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
}
const shapes = (drawing: Drawing) => (openScene(drawScene(drawing)).elements as unknown as Shape[]).filter((e) => ['rectangle', 'ellipse', 'diamond'].includes(e.type));
const overlap = (a: Shape, b: Shape) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const flow: Drawing = {
  boxes: ['Watch', 'Import the file and check every point', 'SQLite', 'Map', 'Run summary'].map((text, i) => ({ id: `b${i}`, text })),
  arrows: [{ from: 'b0', to: 'b1' }, { from: 'b1', to: 'b2', label: 'run' }, { from: 'b2', to: 'b3' }, { from: 'b2', to: 'b4' }],
};

describe('a drawing without places', () => {
  it('goes from left to right along the arrows, without boxes on top of each other', () => {
    const drawn = shapes(flow);
    const x = (i: number) => drawn[i]!.x;
    expect(x(0)).toBeLessThan(x(1));
    expect(x(1)).toBeLessThan(x(2));
    expect(x(3)).toBe(x(4));
    expect(x(3)).toBeGreaterThan(x(2));
    drawn.forEach((a, i) => drawn.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)));
    expect(sketchArrows(drawScene(flow))).toHaveLength(4);
  });

  it('goes down when asked', () => {
    const drawn = shapes({ ...flow, direction: 'down' });
    expect(drawn[1]!.y).toBeGreaterThan(drawn[0]!.y);
    expect(drawn[3]!.y).toBe(drawn[4]!.y);
  });

  it('copes with a circle and with boxes that have no arrow', () => {
    const drawn = shapes({ boxes: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, text: id })), arrows: [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }] });
    expect(drawn).toHaveLength(5);
    drawn.forEach((a, i) => drawn.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)));
  });

  it('breaks long words into lines that fit the box', () => {
    const elements = openScene(drawScene(flow)).elements as unknown as Shape[];
    const words = elements.find((e) => e.type === 'text' && e.text?.startsWith('Import'))!;
    expect(words.text!.split('\n').length).toBeGreaterThan(1);
    expect(words.width).toBeLessThan(shapes(flow)[1]!.width);
  });
});
