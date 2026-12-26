import type { Drawing, Mark, Place } from '@yapshelf/core/drawing';
import { css, mix, type Palette, type Rgb } from '../graph/look';
import { textWidth } from './paint';

interface Page {
  title: string;
  clear: boolean;
  palette: Palette;
}

const TEXT = { size: 13, weight: 500 };
const SMALL = { size: 12, weight: 450 };
const inks = ({ surface, text }: Palette) => ({ text: css(text), soft: css(mix(surface, text, 0.75)), line: css(mix(surface, text, 0.12)), empty: css(mix(surface, text, 0.05)) });
const page = ({ title, clear, palette }: Page, width: number, height: number, marks: Mark[]): Drawing => ({
  title,
  width,
  height,
  ...(!clear && { background: css(palette.surface) }),
  font: palette.font,
  marks,
});

/** One colour from a little to a lot, in the same steps as on the page. */
const LEVELS = 5;
export const levelOf = (value: number, most: number) => Math.ceil((value / most) * LEVELS);
const shade = ({ surface, hues }: Palette, level: number): string => css(mix(surface, hues[0]!, level * 0.14));

export interface Bar {
  parts: { value: number; color: Rgb }[];
  /** Under the bar. More than one line is possible. */
  label?: string;
}

/** Bars on a scale. `legend` says what the colours mean, when there are several. */
export function barsDrawing(on: Page, bars: readonly Bar[], scale: readonly number[], legend: readonly { label: string; color: Rgb }[] = []): Drawing {
  const ink = inks(on.palette);
  const step = Math.max(12, Math.min(64, 720 / bars.length));
  const [left, top, height] = [56, legend.length ? 64 : 32, 280];
  const [right, floor] = [left + step * bars.length, top + height];
  const most = scale.at(-1) ?? 1;
  const y = (value: number) => floor - (value / most) * height;
  const marks: Mark[] = [];
  let x = left;
  for (const { label, color } of legend) {
    marks.push({ kind: 'box', x, y: 21, width: 10, height: 10, radius: 3, color: css(color) }, { kind: 'text', x: x + 17, y: 26, text: label, ...TEXT, color: ink.soft });
    x += 17 + textWidth(label, TEXT.size, TEXT.weight, on.palette.font) + 20;
  }
  for (const value of [0, ...scale]) {
    marks.push({ kind: 'lines', ends: [left, y(value), right, y(value)], color: ink.line, width: 1 }, { kind: 'text', x: left - 10, y: y(value), text: value.toLocaleString(), ...SMALL, color: ink.soft, align: 'end' });
  }
  const width = Math.min(24, step * 0.72);
  bars.forEach((bar, i) => {
    const middle = left + step * (i + 0.5);
    let from = 0;
    for (const { value, color } of bar.parts) {
      const tall = y(from) - y(from + value);
      // A little space between the parts, unless that would leave nothing of one.
      const gap = from && tall > 4 ? 2 : 0;
      marks.push({ kind: 'box', x: middle - width / 2, y: y(from + value), width, height: tall - gap, radius: Math.min(2, tall / 2), color: css(color) });
      from += value;
    }
    bar.label?.split('\n').forEach((text, row) => marks.push({ kind: 'text', x: middle, y: floor + 18 + row * 16, text, ...SMALL, color: ink.soft, align: 'middle' }));
  });
  return page(on, Math.max(right + 24, x + 4), floor + 56, marks);
}

/** A bar per row, with its name before it and its number behind it. */
export function rowsDrawing(on: Page, rows: readonly { label: string; value: number; note: string }[]): Drawing {
  const ink = inks(on.palette);
  const most = Math.max(1, ...rows.map((r) => r.value));
  return page(
    on,
    760,
    rows.length * 36 + 32,
    rows.flatMap((row, i): Mark[] => {
      const y = 34 + i * 36;
      const width = Math.max(2, (row.value / most) * 400);
      return [
        { kind: 'text', x: 24, y, text: row.label, ...TEXT, color: ink.text },
        { kind: 'box', x: 160, y: y - 7, width, height: 14, radius: 4, color: css(on.palette.accent) },
        { kind: 'text', x: 160 + width + 12, y, text: row.note, ...SMALL, color: ink.soft },
      ];
    }),
  );
}

/** Numbers in a table. Darker is more, in the whole table or in each row by itself. */
export function tableDrawing(on: Page, columns: readonly string[], rows: readonly { label: string; values: readonly number[] }[], byRow = false): Drawing {
  const ink = inks(on.palette);
  const [left, top, height] = [230, 52, 40];
  const width = Math.max(64, Math.min(120, 900 / columns.length));
  const highest = Math.max(1, ...rows.flatMap((r) => r.values));
  return page(on, left + columns.length * width + 24, top + rows.length * height + 24, [
    ...columns.map((text, i): Mark => ({ kind: 'text', x: left + (i + 0.5) * width, y: 34, text, ...SMALL, color: ink.soft, align: 'middle' })),
    ...rows.flatMap(({ label, values }, row): Mark[] => {
      const y = top + row * height;
      const most = byRow ? Math.max(1, ...values) : highest;
      return [
        { kind: 'text', x: 24, y: y + height / 2, text: label, size: 13, weight: 600, color: ink.text },
        ...values.flatMap((value, i): Mark[] => {
          const x = left + i * width;
          const cell: Mark = { kind: 'box', x: x + 1, y: y + 1, width: width - 2, height: height - 2, radius: 4, color: value ? shade(on.palette, levelOf(value, most)) : ink.empty };
          return value ? [cell, { kind: 'text', x: x + width / 2, y: y + height / 2, text: String(value), size: 13, weight: 600, color: ink.text, align: 'middle' }] : [cell];
        }),
      ];
    }),
  ]);
}

/** A year with a square for every day, and the weeks as columns. `offset` is the row of the first day. */
export function calendarDrawing(on: Page, days: readonly number[], offset: number, months: readonly { label: string; day: number }[]): Drawing {
  const ink = inks(on.palette);
  const [left, top, step] = [24, 72, 20];
  const most = Math.max(1, ...days);
  const column = (day: number) => Math.floor((day + offset) / 7);
  return page(on, left * 2 + (column(days.length - 1) + 1) * step, top + 7 * step + 24, [
    { kind: 'text', x: left, y: 28, text: on.title, size: 16, weight: 650, color: ink.text },
    ...months.map(({ label, day }): Mark => ({ kind: 'text', x: left + column(day) * step, y: 58, text: label, ...SMALL, color: ink.soft })),
    ...days.map((value, day): Mark => ({ kind: 'box', x: left + column(day) * step, y: top + ((day + offset) % 7) * step, width: 17, height: 17, radius: 3, color: value ? shade(on.palette, levelOf(value, most)) : ink.empty })),
  ]);
}

/** Words in lines, each as large as it is common. */
export function wordsDrawing(on: Page, words: readonly { text: string; size: number }[]): Drawing {
  const widest = 860;
  const lines: { words: { text: string; size: number; width: number }[]; width: number }[] = [];
  for (const word of words) {
    const width = textWidth(word.text, word.size, 600, on.palette.font);
    const line = lines.at(-1);
    if (line && line.width + 26 + width <= widest) {
      line.words.push({ ...word, width });
      line.width += 26 + width;
    } else lines.push({ words: [{ ...word, width }], width });
  }
  const marks: Mark[] = [];
  let y = 32;
  for (const line of lines) {
    const height = Math.max(...line.words.map((w) => w.size)) * 1.35;
    let x = (widest + 64 - line.width) / 2;
    for (const { text, size, width } of line.words) {
      marks.push({ kind: 'text', x, y: y + height / 2, text, size, weight: 600, color: css(on.palette.text) });
      x += width + 26;
    }
    y += height;
  }
  return page(on, widest + 64, Math.ceil(y + 32), marks);
}

/** The word cloud or the graph of words as it is on the page, with what its colours mean. */
export function cloudDrawing(on: Page, words: readonly { text: string; size: number; x: number; y: number; width: number; height: number; color?: Rgb; dot?: number }[], size: { width: number; height: number }, legend: readonly { label: string; color: Rgb }[], ties: readonly { from: Place; to: Place; strength: number }[] = []): Drawing {
  const ink = inks(on.palette);
  const [side, top] = [32, legend.length ? 64 : 32];
  const marks: Mark[] = [];
  let x = side;
  for (const { label, color } of legend) {
    marks.push({ kind: 'box', x, y: 23, width: 10, height: 10, radius: 3, color: css(color) }, { kind: 'text', x: x + 17, y: 28, text: label, ...TEXT, color: ink.soft });
    x += 17 + textWidth(label, TEXT.size, TEXT.weight, on.palette.font) + 20;
  }
  for (const t of ties) marks.push({ kind: 'lines', ends: [side + t.from.x, top + t.from.y, side + t.to.x, top + t.to.y], color: css(mix(on.palette.surface, on.palette.text, 0.22)), width: 1 + t.strength * 2 });
  for (const w of words) {
    const [middle, color] = [side + w.x + w.width / 2, w.color ? css(w.color) : ink.text];
    if (w.dot) marks.push({ kind: 'spots', spots: [{ x: middle, y: top + w.y + 2 + w.dot, r: w.dot }], color: css(mix(on.palette.surface, w.color ?? on.palette.text, 0.78)) });
    const y = w.dot ? w.y + w.dot * 2 + 5 + w.size * 0.65 : w.y + w.height / 2;
    marks.push({ kind: 'text', x: middle, y: top + y, text: w.text, size: w.size, weight: 600, color, align: 'middle', ...(w.dot && { halo: css(on.palette.surface) }) });
  }
  return page(on, Math.max(size.width + side * 2, x), Math.ceil(top + size.height + side), marks);
}
