import { BASELINE, DIAMOND, HALO, SQUARE, type Drawing, type Mark, type Spot } from '@yapshelf/core/drawing';

function outline(ctx: CanvasRenderingContext2D, { x, y, r, shape }: Spot) {
  if (shape === 'square') ctx.roundRect(x - r * SQUARE, y - r * SQUARE, r * SQUARE * 2, r * SQUARE * 2, r * 0.35);
  else if (shape === 'diamond') {
    const far = r * DIAMOND;
    ctx.moveTo(x, y - far);
    ctx.lineTo(x + far, y);
    ctx.lineTo(x, y + far);
    ctx.lineTo(x - far, y);
    ctx.closePath();
  } else {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
}

/** Draws the shapes on a canvas: the graph on the page many times a second, and a picture once. */
export function paintMarks(ctx: CanvasRenderingContext2D, marks: readonly Mark[], font: string) {
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.textBaseline = 'alphabetic';
  for (const mark of marks) {
    ctx.globalAlpha = ('opacity' in mark ? mark.opacity : undefined) ?? 1;
    ctx.fillStyle = ctx.strokeStyle = mark.color ?? 'transparent';
    ctx.beginPath();
    if (mark.kind === 'lines') {
      const { ends } = mark;
      for (let i = 0; i < ends.length; i += 4) {
        ctx.moveTo(ends[i]!, ends[i + 1]!);
        ctx.lineTo(ends[i + 2]!, ends[i + 3]!);
      }
      ctx.lineWidth = mark.width;
      ctx.stroke();
    } else if (mark.kind === 'spots') {
      for (const spot of mark.spots) outline(ctx, spot);
      if (mark.ring) {
        ctx.lineWidth = mark.ring;
        ctx.stroke();
      } else ctx.fill();
    } else if (mark.kind === 'area') {
      for (const p of mark.corners) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      ctx.lineWidth = mark.edge * 2;
      ctx.fill();
      ctx.stroke();
    } else if (mark.kind === 'box') {
      ctx.roundRect(mark.x, mark.y, mark.width, mark.height, mark.radius ?? 0);
      if (mark.color) ctx.fill();
      if (mark.edge) {
        ctx.strokeStyle = mark.edge;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    } else {
      const y = mark.y + mark.size * BASELINE;
      ctx.font = fontOf(mark.size, mark.weight ?? 400, font);
      ctx.textAlign = mark.align === 'middle' ? 'center' : (mark.align ?? 'start');
      if (mark.halo) {
        ctx.lineWidth = HALO;
        ctx.strokeStyle = mark.halo;
        ctx.strokeText(mark.text, mark.x, y);
      }
      ctx.fillText(mark.text, mark.x, y);
    }
  }
  ctx.globalAlpha = 1;
}

const fontOf = (size: number, weight: number, font: string) => `${weight} ${size}px ${font}`;

let ruler: CanvasRenderingContext2D | null | undefined;
const widths = new Map<string, number>();

/** How wide a text will be. */
export function textWidth(text: string, size: number, weight: number, font: string): number {
  const key = fontOf(size, weight, font) + text;
  let width = widths.get(key);
  if (width === undefined) {
    ruler ??= document.createElement('canvas').getContext('2d');
    if (ruler) ruler.font = fontOf(size, weight, font);
    width = ruler?.measureText(text).width ?? text.length * size * 0.55;
    widths.set(key, width);
  }
  return width;
}

/** Larger pictures than this make some browsers give up. */
const LONGEST_SIDE = 8000;
const MOST_PIXELS = 40_000_000;

/** A picture is twice as sharp as it is large on the page, if it is not too large for that. */
const sharpness = ({ width, height }: Drawing) => Math.min(2, LONGEST_SIDE / Math.max(width, height), Math.sqrt(MOST_PIXELS / (width * height)));

/** "2,400 × 1,650 pixels" */
export function pngSize(drawing: Drawing): string {
  const [width, height] = [drawing.width, drawing.height].map((side) => Math.round(side * sharpness(drawing)).toLocaleString());
  return `${width} × ${height} pixels`;
}

/** Fills a canvas with a drawing. One step in the drawing is `scale` pixels. */
export function paintSheet(ctx: CanvasRenderingContext2D, { width, height, background, font }: Omit<Drawing, 'marks'>, marks: readonly Mark[], scale: number) {
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width * scale, height * scale);
  }
  ctx.save();
  ctx.scale(scale, scale);
  paintMarks(ctx, marks, font);
  ctx.restore();
}

/** The drawing as a PNG file. Nothing when the browser cannot make it. */
export function drawingToPng(drawing: Drawing): Uint8Array | undefined {
  const { width, height, marks } = drawing;
  const scale = sharpness(drawing);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  paintSheet(ctx, drawing, marks, scale);
  // Not `toBlob`: Chrome lets that wait for a quiet moment, which can take seconds.
  const [head, data] = canvas.toDataURL('image/png').split(',');
  if (!head?.startsWith('data:image/png') || !data) return;
  return Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
}
