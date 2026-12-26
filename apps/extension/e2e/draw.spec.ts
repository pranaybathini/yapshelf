import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const garden = new URL('../../../docs/qa/fixtures/garden-demo.json', import.meta.url);

async function openBoard(page: Page, chats = 90) {
  const data = JSON.parse(await readFile(garden, 'utf8')) as { conversations: unknown[] };
  const file = { name: 'chats.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...data, conversations: data.conversations.slice(0, chats) })) };
  await page.goto(page.url().split('#')[0] + '#/settings');
  await page.getByLabel('Choose a file to import').setInputFiles(file);
  await expect(page.getByRole('status').filter({ hasText: `${chats} new conversations` })).toBeVisible();
  await page.goto(page.url().split('#')[0] + '#/graph');
  await page.getByRole('button', { name: 'Shapes' }).click();
  await page.getByRole('button', { name: 'Draw your own' }).click();
  await expect(page.getByRole('application', { name: 'Drawing board' })).toBeFocused();
}

async function draw(page: Page, ...points: [number, number][]) {
  await page.mouse.move(...points[0]!);
  await page.mouse.down();
  for (const p of points.slice(1)) await page.mouse.move(...p, { steps: 5 });
  await page.mouse.up();
}

const rearrange = async (page: Page) => {
  await page.getByRole('button', { name: 'Rearrange my chats' }).click();
  await expect(page.getByRole('button', { name: 'Done' })).toBeFocused();
  await expect(page.locator('.ys-draw__stage canvas')).toHaveAttribute('data-settled', 'true', { timeout: 15_000 });
};

/** Which part of the window has something in it, dots and ink alike, as parts of its width and height. */
const filled = (page: Page) =>
  page.locator('.ys-draw__stage canvas').evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const { width, height } = canvas;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
    let [left, right, top, bottom] = [width, 0, height, 0];
    for (let i = 3; i < data.length; i += 4) {
      if (data[i]! < 40) continue;
      const [x, y] = [((i - 3) / 4) % width, Math.floor((i - 3) / 4 / width)];
      [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
    }
    return { width: (right - left) / width, height: (bottom - top) / height, left: left / width, right: right / width, top: top / height, bottom: bottom / height };
  });

test('chats form what was drawn by hand, and the drawing can be changed afterwards', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openBoard(page);
  const box = (await page.getByRole('application', { name: 'Drawing board' }).boundingBox())!;
  expect(box).toEqual({ x: 0, y: 0, ...page.viewportSize()! });

  // A wide, low line: the chats have to be wide and low as well.
  await draw(page, [300, 400], [600, 380], [900, 400]);
  await rearrange(page);
  const line = await filled(page);
  expect(line.width).toBeGreaterThan(0.7);
  expect(line.height).toBeLessThan(0.2);
  await page.getByRole('button', { name: 'Done' }).click();
  const mode = page.getByRole('status', { name: 'Map mode' });
  await expect(mode).toContainText('Your drawing');

  await mode.getByRole('button', { name: 'Edit drawing' }).click();
  await expect(page.locator('[data-ink]')).toHaveCount(1);
  await draw(page, [600, 200], [600, 600]);
  await rearrange(page);
  expect((await filled(page)).height).toBeGreaterThan(0.6);
  // One step back is the board, and the next one is the graph as it was.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Rearrange my chats' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(mode).toContainText('Your drawing');
});

test('a typed name fills the window with only a few chats, and can be resized and saved', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openBoard(page, 5);
  await page.keyboard.press('t');
  await page.mouse.click(200, 300);
  await page.getByRole('textbox', { name: 'Text' }).pressSequentially('Robin');
  await page.keyboard.press('Enter');
  const text = page.locator('[data-ink="text"]');
  await expect(text).toHaveText('Robin');
  await expect(text).toHaveCount(1);

  const before = (await text.boundingBox())!;
  const handle = (await page.locator('[data-handle] circle').last().boundingBox())!;
  const at = [handle.x + handle.width / 2, handle.y + handle.height / 2] as const;
  await draw(page, [...at], [at[0] - before.width / 2, at[1] - before.height / 2]);
  expect((await text.boundingBox())!.width / before.width).toBeCloseTo(0.5, 1);

  await rearrange(page);
  const { width, left, right } = await filled(page);
  expect(width).toBeGreaterThan(0.7);
  expect(Math.abs(left - (1 - right))).toBeLessThan(0.05);
  await page.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('button', { name: 'Export graph' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export graph' });
  await dialog.getByRole('radio', { name: 'SVG', exact: true }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download' }).click()]);
  expect(download.suggestedFilename()).toBe('yapshelf-your-drawing.svg');
  expect(await readFile(await download.path(), 'utf8')).toMatch(/<text [^>]*font-weight="800"[^>]*>Robin<\/text>/);
});
