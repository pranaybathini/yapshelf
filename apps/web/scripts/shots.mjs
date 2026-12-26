// Takes the pictures of the app on the site, from the sample library, in the three themes of the site.
// Build first, then: pnpm exec vite preview --port 4183 & node scripts/shots.mjs http://127.0.0.1:4183
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const site = process.argv[2] ?? 'http://127.0.0.1:4183';
const out = join(import.meta.dirname, '..', 'public', 'shots');
const THEMES = { paper: 'paper', light: 'light', dark: 'midnight' };

/** Each picture: where to go, what to do there, which part of the page to keep, and at most how much of its height. */
const SHOTS = [
  { name: 'graph', at: '#/graph', part: '.ys-graph', width: 1300, height: 940, wait: 5000 },
  {
    name: 'chat',
    at: '#/graph',
    part: '.ys-graph',
    width: 1300,
    height: 940,
    wait: 4000,
    act: async (page) => {
      await page.getByLabel('Find in graph').fill('battery');
      await page.getByRole('button', { name: /GPS battery drain/ }).first().click();
      await page.waitForTimeout(2500);
    },
  },
  { name: 'note', at: '#/notes', part: '.ys-notes', width: 1040, height: 1100, most: 580, act: (page) => page.getByRole('link', { name: /Trail app: where it stands/ }).click() },
  { name: 'diagram', at: '#/diagrams', part: '.excalidraw', width: 1040, height: 900, most: 580, act: (page) => page.getByRole('link', { name: /How a run gets/ }).first().click(), wait: 1500 },
  { name: 'words', at: '#/insights/words', part: '.ys-words', width: 1240, height: 1000, wait: 1500 },
];

await mkdir(out, { recursive: true });
const browser = await chromium.launch();

/** Playwright writes PNG. A browser can turn that into a WebP of a tenth of the size. */
async function webp(page, png) {
  const address = await page.evaluate(async (data) => {
    const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = document.createElement('canvas');
    canvas.width = picture.width;
    canvas.height = picture.height;
    canvas.getContext('2d').drawImage(picture, 0, 0);
    return canvas.toDataURL('image/webp', 0.86);
  }, png.toString('base64'));
  return Buffer.from(address.split(',')[1], 'base64');
}

const only = process.argv.slice(3);
await Promise.all(
  Object.entries(THEMES).map(async ([suffix, theme]) => {
    const context = await browser.newContext({ deviceScaleFactor: 2, reducedMotion: 'reduce' });
    await context.addInitScript((t) => {
      localStorage.setItem('yapshelf.tour', '1');
      localStorage.setItem('yapshelf.appearance', JSON.stringify({ theme: t }));
    }, theme);
    const page = await context.newPage();
    const blank = await browser.newPage();
    await page.goto(`${site}/app/`);
    await page.getByRole('button', { name: 'Load demo data' }).click();
    await page.getByRole('navigation', { name: 'Workspace' }).waitFor();
    for (const { name, at, part, width, height, most, wait = 600, act } of SHOTS) {
      if (only.length && !only.includes(name)) continue;
      await page.setViewportSize({ width, height });
      await page.evaluate((hash) => (location.hash = hash), '#/settings');
      await page.evaluate((hash) => (location.hash = hash), at);
      await page.locator(part).first().or(page.getByRole('main')).first().waitFor();
      await page.waitForTimeout(act ? 1200 : 0);
      await act?.(page);
      await page.waitForTimeout(wait);
      await page.addStyleTag({ content: `.ys-dock{display:none!important} ${part}{border:0!important;border-radius:0!important;box-shadow:none!important}` });
      const box = await page.locator(part).first().boundingBox();
      const png = await page.screenshot({ clip: { ...box, height: Math.min(box.height, most ?? Infinity) } });
      const file = await webp(blank, png);
      await writeFile(join(out, `${name}-${suffix}.webp`), file);
      console.warn(`${name}-${suffix}.webp`, `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, `${Math.round(file.length / 1000)} kB`);
    }
  }),
);
await browser.close();
