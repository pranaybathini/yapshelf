// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Checks the colour tokens for WCAG 2.2 AA in all four themes and every accent choice. Text
 * pairs need 4.5:1, control borders 3:1 (1.4.11). Highlight marks are checked as the type colour
 * tinted over the surface, the way the reader draws them. The accent used for text is the accent
 * base mixed toward the text colour, as tokens.css does with color-mix.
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

type RGB = [number, number, number];
const paper = block(':root');
const themes: Record<string, Record<string, string>> = {
  paper,
  light: { ...paper, ...block(":root[data-ys-theme='light']") },
  sepia: { ...paper, ...block(":root[data-ys-theme='sepia']") },
  midnight: { ...paper, ...block(":root[data-ys-theme='midnight'],\n:root[data-ys-theme='dark']") },
};
const midnightMedia = block(":root:not([data-ys-theme])");
const ACCENTS = ['neutral', 'blue', 'violet', 'bronze', 'rose'] as const;

function rgb(hex: string): RGB {
  const n = parseInt(hex.replace('#', ''), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
function luminance([r, g, b]: RGB): number {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function ratio(a: RGB, b: RGB): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function mix(a: RGB, b: RGB, pct: number): RGB {
  return [0, 1, 2].map((i) => Math.round(a[i]! * pct + b[i]! * (1 - pct))) as RGB;
}

/** The accent for text, derived the way tokens.css derives it. */
function accentFor(t: Record<string, string>, base: string): { accent: RGB; hover: RGB; soft: RGB } {
  const text = rgb(t['ys-text']!);
  const w = parseFloat(t['ys-accent-mix']!) / 100;
  const b = rgb(base);
  return { accent: mix(b, text, w), hover: mix(b, text, w * 0.72), soft: mix(b, rgb(t['ys-bg']!), 0.12) };
}

const TEXT = ['text', 'text-2', 'text-3', 'danger', 'ok', 'warn'];
const TYPES = ['decision', 'idea', 'question', 'note', 'learning', 'solution', 'task', 'reference'];
const PROJECTS = ['project-ink', 'project-moss', 'project-clay', 'project-sky', 'project-plum', 'project-sand'];
const SURFACES = ['bg', 'surface', 'surface-2'];

describe.each(Object.entries(themes))('%s theme', (_name, t) => {
  const c = (name: string) => rgb(t[`ys-${name}`] ?? t[name]!);

  it.each([...TEXT, ...TYPES, ...PROJECTS].flatMap((fg) => SURFACES.map((bg) => [fg, bg])))('%s on %s meets 4.5:1', (fg, bg) => {
    expect(ratio(c(fg!), c(bg!))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['theme', ...ACCENTS])('the %s accent is readable on every surface', (choice) => {
    const base = choice === 'theme' ? t['ys-accent-base']! : css.match(new RegExp(`data-ys-accent='${choice}'\\] \\{ --ys-accent-base: (#[0-9a-f]{6})`))![1]!;
    const { accent, hover, soft } = accentFor(t, base);
    for (const bg of SURFACES) {
      expect(ratio(accent, c(bg)), `accent on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(ratio(accent, soft), 'accent on accent-soft').toBeGreaterThanOrEqual(4.5);
    expect(ratio(c('text'), soft), 'text on accent-soft').toBeGreaterThanOrEqual(4.5);
    expect(ratio(rgb(t['ys-accent-text']!), accent), 'accent-text on accent').toBeGreaterThanOrEqual(4.5);
    expect(ratio(rgb(t['ys-accent-text']!), hover), 'accent-text on accent-hover').toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['danger', 'danger-soft'],
    ['warn', 'warn-soft'],
    ['text', 'mark'],
    ['text', 'surface-3'],
    ['text-2', 'surface-3'],
    ['bg', 'text'],
  ])('%s on %s meets 4.5:1', (fg, bg) => {
    expect(ratio(c(fg!), c(bg!))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(SURFACES)('control border on %s meets 3:1', (bg) => {
    expect(ratio(c('control-border'), c(bg))).toBeGreaterThanOrEqual(3);
  });

  it.each(TYPES)('text stays readable on a %s highlight', (type) => {
    const tint = parseFloat(t['ys-mark-tint']!) / 100;
    const markBg = mix(c(type), c('surface'), tint);
    expect(ratio(c('text'), markBg)).toBeGreaterThanOrEqual(4.5);
  });

  it('syntax colours are readable on the code background', () => {
    const bg = rgb(t['ys-code-bg'] === 'var(--ys-surface-2)' ? t['ys-surface-2']! : t['ys-code-bg']!);
    for (const k of ['keyword', 'string', 'number', 'comment', 'fn']) {
      expect(ratio(rgb(t[`ys-syn-${k}`]!), bg), k).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('theme blocks', () => {
  it('the device-dark block matches Midnight', () => {
    const forced = block(":root[data-ys-theme='midnight'],\n:root[data-ys-theme='dark']");
    expect(midnightMedia).toEqual(forced);
  });

  it('keeps every token name the lead set', () => {
    const required = [
      'bg', 'surface', 'surface-2', 'surface-3', 'border', 'border-strong', 'text', 'text-2', 'text-3', 'accent',
      'accent-hover', 'accent-text', 'accent-soft', ...TYPES, 'mark', 'danger', 'danger-soft', 'ok', 'warn', 'warn-soft',
      'font', 'font-display', 'mono', 'text-xs', 'text-sm', 'text-md', 'text-lg', 'text-xl', 'text-2xl', 'text-3xl',
      'text-4xl', 'space-1', 'space-8', 'radius-sm', 'radius', 'radius-lg', 'shadow-1', 'shadow-2', 'focus', 'ease',
      'dur-fast', 'dur',
    ];
    for (const name of required) expect(paper[`ys-${name}`], name).toBeDefined();
  });
});
