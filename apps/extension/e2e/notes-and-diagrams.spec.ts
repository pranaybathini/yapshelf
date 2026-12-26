import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, importFile, importResult, openSection, test } from './fixtures';

const sample = resolve(import.meta.dirname, '../../../docs/qa/fixtures/garden-demo.json');

/** Draws a box from the board's own shortcut. */
async function drawBox(page: Page) {
  const board = page.locator('.excalidraw canvas.interactive');
  await expect(board).toBeVisible();
  const area = (await board.boundingBox())!;
  await page.locator('.excalidraw').first().focus();
  await page.keyboard.press('r');
  await page.mouse.move(area.x + area.width / 2 - 80, area.y + area.height / 2 - 40);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width / 2 + 80, area.y + area.height / 2 + 40, { steps: 5 });
  await page.mouse.up();
}

test('a note is written full size, linked to a chat, and still there after a reload', async ({ openLibrary }) => {
  const page = await openLibrary();
  await importFile(page, sample);
  await expect(importResult(page, 'garden-demo.json')).toBeVisible();
  await openSection(page, 'Notes');
  await page.getByRole('button', { name: 'New note' }).first().click();
  await expect(page.getByLabel('Note title')).toBeFocused();
  await page.keyboard.type('Spring plan');
  await page.getByLabel('Note text').click();
  await page.keyboard.type('Look at [[');
  const options = page.getByRole('listbox', { name: 'Link to' });
  const first = options.getByRole('option').first();
  await expect(first).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Note text')).toHaveValue(/^Look at \[.+\]\(yapshelf:\/\/\w+\/.+\)$/);
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Note title')).toHaveValue('Spring plan');
  // It opens as a page to read, and a click in the text writes on.
  const written = page.locator('.ys-note__read');
  await expect(written.getByRole('link')).toBeVisible();
  await written.getByText('Look at').click({ position: { x: 5, y: 10 } });
  await expect(page.getByLabel('Note text')).toBeFocused();
  await expect(page.getByLabel('Note text')).toHaveValue(/^Look at \[/);
  // Most of the window is for writing.
  const box = (await page.getByLabel('Note text').boundingBox())!;
  expect(box.width).toBeGreaterThan(500);

  await page.setViewportSize({ width: 375, height: 760 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test('a diagram is saved while you draw, and comes out as an Excalidraw file that opens again', async ({ openLibrary }) => {
  const page = await openLibrary();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openSection(page, 'Diagrams');
  await page.getByRole('button', { name: 'New diagram' }).click();
  await drawBox(page);
  await page.getByLabel('Diagram title').fill('Water route');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  const saving = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download as an Excalidraw file' }).click();
  const file = await saving;
  expect(file.suggestedFilename()).toBe('Water-route.excalidraw');
  const drawing = await readFile(await file.path());
  expect((JSON.parse(drawing.toString()) as { elements: { type: string }[] }).elements.map((e) => e.type)).toEqual(['rectangle']);

  await page.reload();
  await expect(page.getByLabel('Diagram title')).toHaveValue('Water route');
  await page.getByRole('link', { name: 'All diagrams' }).click();
  const list = page.getByRole('list', { name: 'Your diagrams' });
  await expect(list.getByRole('link', { name: /Water route/ }).locator('img')).toBeVisible();
  await page.getByLabel('Excalidraw file').setInputFiles({ name: 'Copy.excalidraw', mimeType: 'application/json', buffer: drawing });
  await expect(page.getByLabel('Diagram title')).toHaveValue('Copy');
  await page.getByRole('link', { name: 'All diagrams' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('the last thing you drew is kept when you leave or close the tab at once', async ({ openLibrary, context }) => {
  let page = await openLibrary();
  await openSection(page, 'Diagrams');
  await page.getByRole('button', { name: 'New diagram' }).click();
  await drawBox(page);
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  const address = page.url();
  const shapes = async (from: Page) => {
    const saving = from.waitForEvent('download');
    await from.getByRole('button', { name: 'Download as an Excalidraw file' }).click();
    return (JSON.parse((await readFile(await (await saving).path())).toString()) as { elements: unknown[] }).elements.length;
  };

  await drawBox(page);
  await page.getByRole('link', { name: 'All diagrams' }).click();
  await page.getByRole('list', { name: 'Your diagrams' }).getByRole('link').click();
  await expect(page.locator('.excalidraw canvas.interactive')).toBeVisible();
  expect(await shapes(page)).toBe(2);

  await drawBox(page);
  // The call itself does not wait until the tab is gone.
  await Promise.all([page.waitForEvent('close'), page.close({ runBeforeUnload: true })]);
  page = await context.newPage();
  await page.goto(address);
  await expect(page.locator('.excalidraw canvas.interactive')).toBeVisible();
  expect(await shapes(page)).toBe(3);
});
