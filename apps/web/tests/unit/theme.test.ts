import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function declarations(css: string): Map<string, string> {
  return new Map([...css.matchAll(/(--ys-[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
}

function block(css: string, start: string, end?: string): string {
  const from = css.indexOf(start);
  expect(from, `missing ${start}`).toBeGreaterThanOrEqual(0);
  const to = end ? css.indexOf(end, from + start.length) : css.length;
  return css.slice(from, to < 0 ? css.length : to);
}

describe('theme override', () => {
  const tokens = readFileSync(join(__dirname, '../../../../packages/ui/src/tokens.css'), 'utf8');
  const theme = readFileSync(join(__dirname, '../../src/styles/theme.css'), 'utf8');
  const tokenLight = declarations(block(tokens, ':root {', '@media (prefers-color-scheme: dark)'));
  const tokenDark = declarations(block(tokens, '@media (prefers-color-scheme: dark)', '@media (prefers-reduced-motion'));
  const themeDark = declarations(block(theme, ':root[data-theme="dark"]', ':root[data-theme="light"]'));
  const themeLight = declarations(block(theme, ':root[data-theme="light"]'));

  it('mirrors every dark token value from @yapshelf/ui', () => {
    expect(Object.fromEntries(themeDark)).toEqual(Object.fromEntries(tokenDark));
  });

  it('restores the light value of every token the dark theme changes', () => {
    const expected = Object.fromEntries([...tokenDark.keys()].map((k) => [k, tokenLight.get(k)]));
    expect(Object.fromEntries(themeLight)).toEqual(expected);
  });
});
