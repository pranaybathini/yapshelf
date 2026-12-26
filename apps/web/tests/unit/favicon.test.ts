import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(import.meta.dirname, '../..', path));

// If these fail after a change to the icon, run: pnpm --filter @yapshelf/extension icons
it('shows the same icon as the extension', () => {
  expect(read('public/favicon.svg').equals(read('../extension/assets/icon.svg'))).toBe(true);
});

it('has a favicon.ico with the small sizes for browsers and search engines', () => {
  const ico = read('public/favicon.ico');
  expect([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([0, 1, 3]);
  [16, 32, 48].forEach((size, i) => {
    const entry = 6 + i * 16;
    expect([ico[entry], ico[entry + 1]]).toEqual([size, size]);
    const start = ico.readUInt32LE(entry + 12);
    const picture = ico.subarray(start, start + ico.readUInt32LE(entry + 8));
    expect(picture.equals(read(`../extension/public/icon/${size}.png`))).toBe(true);
  });
});

it('names both icons on every page', () => {
  const page = read('index.html').toString();
  expect(page).toContain('<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48" />');
  expect(page).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml" />');
});
