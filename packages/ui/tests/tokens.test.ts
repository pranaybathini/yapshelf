// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Checks the colour tokens for WCAG 2.2 AA in both themes. Text pairs need 4.5:1,
 * control borders 3:1 (1.4.11). Highlight marks are checked as the type colour tinted
 * over the surface, the way the reader draws them.
 */
const css = readFileSync(fileURLToPath(new URL('../src/tokens.css', import.meta.url)), 'utf8');

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`No block for ${selector}`);
  const body = css.slice(start + selector.length + 2, css.indexOf('}', start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) out[m[1]!] = m[2]!.trim();
  return out;
}

const light = block(':root');
const darkForced = block(":root[data-ys-theme='dark']");
const darkMedia = block(":root:not([data-ys-theme='light'])");
const dark = { ...light, ...darkForced };

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
function luminance([r, g, b]: [number, number, number]): number {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function ratio(a: [number, number, number], b: [number, number, number]): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function mix(a: [number, number, number], b: [number, number, number], pct: number): [number, number, number] {
  return [0, 1, 2].map((i) => Math.round(a[i]! * pct + b[i]! * (1 - pct))) as [number, number, number];
}

const TEXT = ['text', 'text-2', 'text-3', 'accent', 'danger', 'ok', 'warn'];
const TYPES = ['decision', 'idea', 'question', 'note', 'learning', 'solution', 'task', 'reference'];
const PROJECTS = ['project-ink', 'project-moss', 'project-clay', 'project-sky', 'project-plum', 'project-sand'];
const SURFACES = ['bg', 'surface', 'surface-2'];

describe.each([
  ['light', light],
  ['dark', dark],
])('%s theme', (_name, t) => {
  const c = (name: string) => rgb(t[`ys-${name}`] ?? t[name]!);

  it.each([...TEXT, ...TYPES, ...PROJECTS].flatMap((fg) => SURFACES.map((bg) => [fg, bg])))('%s on %s meets 4.5:1', (fg, bg) => {
    expect(ratio(c(fg), c(bg))).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['accent-text', 'accent'],
    ['accent-text', 'accent-hover'],
    ['accent', 'accent-soft'],
    ['text', 'accent-soft'],
    ['danger', 'danger-soft'],
    ['warn', 'warn-soft'],
    ['text', 'mark'],
    ['text', 'surface-3'],
    ['text-2', 'surface-3'],
    ['surface', 'danger'],
    ['bg', 'text'],
  ])('%s on %s meets 4.5:1', (fg, bg) => {
    expect(ratio(c(fg), c(bg))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(SURFACES)('control border on %s meets 3:1', (bg) => {
    expect(ratio(c('control-border'), c(bg))).toBeGreaterThanOrEqual(3);
  });

  it.each(TYPES)('text stays readable on a %s highlight', (type) => {
    const tint = parseFloat(t['ys-mark-tint']!) / 100;
    const markBg = mix(c(type), c('surface'), tint);
    expect(ratio(c('text'), markBg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('theme blocks', () => {
  it('the forced dark block and the media query block match', () => {
    expect(darkMedia).toEqual(darkForced);
  });

  it('keeps every token name the lead set', () => {
    const required = [
      'bg', 'surface', 'surface-2', 'surface-3', 'border', 'border-strong', 'text', 'text-2', 'text-3', 'accent',
      'accent-hover', 'accent-text', 'accent-soft', ...TYPES, 'mark', 'danger', 'danger-soft', 'ok', 'warn', 'warn-soft',
      'font', 'font-display', 'mono', 'text-xs', 'text-sm', 'text-md', 'text-lg', 'text-xl', 'text-2xl', 'text-3xl',
      'text-4xl', 'space-1', 'space-8', 'radius-sm', 'radius', 'radius-lg', 'shadow-1', 'shadow-2', 'focus', 'ease',
      'dur-fast', 'dur',
    ];
    for (const name of required) expect(light[`ys-${name}`], name).toBeDefined();
  });
});
