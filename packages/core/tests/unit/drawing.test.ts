import { describe, expect, it } from 'vitest';
import { diagramOf } from '../../src/diagram/index';
import { diagramDrawing, drawingToSvg, type Drawing } from '../../src/drawing';

const drawing: Drawing = {
  title: 'My <graph>',
  width: 400,
  height: 300,
  background: '#ffffff',
  font: 'Figtree, "Segoe UI", sans-serif',
  marks: [
    { kind: 'area', corners: [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 20, y: 30 }], color: '#eeeeee', edge: 12 },
    { kind: 'lines', ends: [10, 10, 50.12345, 60, 50, 60, 90, 20], color: '#999999', width: 1.5, opacity: 0.4 },
    { kind: 'spots', color: '#037c5d', spots: [{ x: 10, y: 10, r: 4, label: '<b>Mulch</b> & "worms"' }, { x: 50, y: 60, r: 5, shape: 'square' }, { x: 90, y: 20, r: 5, shape: 'diamond' }] },
    { kind: 'box', x: 5, y: 5, width: 20, height: 10, radius: 3, color: '#ffffff', edge: '#037c5d' },
    { kind: 'text', x: 30, y: 40, text: '</text><script>alert(1)</script>', size: 13, color: '#111111', halo: '#ffffff' },
  ],
};

describe('a drawing as an SVG file', () => {
  const svg = drawingToSvg(drawing);

  it('has one element for every dot and every line, so each can be moved in a drawing program', () => {
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="400" height="300" viewBox="0 0 400 300"/);
    expect(svg.match(/<circle /g)).toHaveLength(1);
    expect(svg.match(/<line /g)).toHaveLength(2);
    expect(svg).toContain('x2="50.12"');
  });

  it('shows a title as text, whatever is in it', () => {
    expect(svg).toContain('<title>My &lt;graph&gt;</title>');
    expect(svg).toContain('<title>&lt;b&gt;Mulch&lt;/b&gt; &amp; &quot;worms&quot;</title>');
    expect(svg).not.toMatch(/<(script|b)\b/);
  });

  it('can have no background', () => {
    expect(svg).toContain('<rect width="400" height="300" fill="#ffffff"/>');
    expect(drawingToSvg({ ...drawing, background: undefined })).not.toContain('<rect width="400"');
  });

  it('loads nothing', () => {
    expect(svg.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/href|url\(|https?:|<style|<image/);
  });
});

it('a diagram can be drawn, to show what the file will look like', () => {
  const node = (id: string, label: string) => ({ id: `c:${id}`, kind: 'conversation' as const, label, ref: id, weight: 1, cluster: 0, degree: 1 });
  const diagram = diagramOf(
    { nodes: [node('a', 'Mulch'), node('b', 'How deep should a raised bed for carrots be')], edges: [{ a: 'c:a', b: 'c:b', kind: 'link', weight: 1 }], clusters: [{ index: 0, label: 'soil', terms: [], conversations: 2, size: 2 }] },
    { title: 'Soil', placeOf: () => undefined, colourOf: () => '#037c5d', chats: new Map() },
  );
  const { marks, width, height } = diagramDrawing(diagram, 'Figtree');
  const boxes = marks.filter((m) => m.kind === 'box');
  expect(boxes).toHaveLength(2);
  for (const b of boxes) {
    expect(b.x).toBeGreaterThan(0);
    expect(b.x + b.width).toBeLessThan(width);
    expect(b.y + b.height).toBeLessThan(height);
  }
  expect(marks.filter((m) => m.kind === 'lines')).toHaveLength(1);
  expect(marks.flatMap((m) => (m.kind === 'text' ? [m.text] : []))).toEqual(['Mulch', 'How deep should a raised', 'bed for carrots be']);
});
