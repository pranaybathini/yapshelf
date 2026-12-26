import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, importFile, importResult, openSection, test } from './fixtures';

const sample = resolve(import.meta.dirname, '../../../docs/qa/fixtures/garden-demo.json');
const cloud = (page: Page) => page.getByRole('list', { name: 'Words by number of chats' });

async function openWords(page: Page) {
  await importFile(page, sample);
  await expect(importResult(page, 'garden-demo.json')).toBeVisible();
  await openSection(page, 'Insights');
  await page.getByRole('link', { name: 'Open the full word cloud' }).click();
  await expect(cloud(page).getByRole('link').first()).toBeVisible();
}

/** How many pairs of words lie on top of each other, and how many stick out of the cloud. */
const faults = (page: Page) =>
  cloud(page).evaluate((list) => {
    const frame = list.getBoundingClientRect();
    const boxes = [...list.querySelectorAll('a')].map((a) => a.getBoundingClientRect());
    const covers = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5));
    const outside = boxes.filter((b) => b.left < frame.left - 0.5 || b.right > frame.right + 0.5 || b.top < frame.top - 0.5 || b.bottom > frame.bottom + 0.5);
    return { words: boxes.length, covered: covers.length, outside: outside.length };
  });

test('the word cloud has its own page, from a wide window to a phone', async ({ openLibrary, context }) => {
  const page = await openLibrary();
  await openWords(page);
  await expect(page.getByText('59 words in 90 chats')).toBeVisible();
  // It was opened from halfway down Insights, and still starts at its own top.
  await expect(page.getByRole('heading', { name: 'Insights', level: 1 })).toBeInViewport();
  for (const width of [1440, 900, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(() => faults(page)).toEqual({ words: 59, covered: 0, outside: 0 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }

  // The address is all it takes to open it, and a word on it, in a tab of its own.
  const own = await context.newPage();
  await own.goto(`${page.url().split('#')[0]}#/insights/words?w=greenhouse`);
  await expect(own.getByRole('region', { name: 'greenhouse' }).getByText('10 chats, said 10 times')).toBeVisible();
});

test('a word leads to its chats, its neighbours and search, by mouse and by keyboard', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openWords(page);
  const first = cloud(page).getByRole('link').first();
  await first.focus();
  await page.keyboard.press('ArrowRight');
  const word = (await page.evaluate(() => document.activeElement?.textContent))!;
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: word })).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(cloud(page).getByRole('link', { name: new RegExp(`^${word},`) })).toBeFocused();

  await cloud(page).getByRole('link', { name: /^greenhouse,/ }).click();
  const panel = page.getByRole('region', { name: 'greenhouse' });
  await panel.getByRole('list', { name: 'Often in the same chats' }).getByRole('link', { name: /^humidity,/ }).click();
  await expect(page.getByRole('region', { name: 'humidity' })).toBeVisible();
  await page.goBack();
  await panel.getByRole('link', { name: 'Search for it' }).click();
  await expect(page.getByRole('searchbox', { name: 'Search', exact: true })).toHaveValue('greenhouse');
  await expect(page.getByRole('link', { name: /^Greenhouse · .* Conversation$/ })).toHaveCount(10);
  await page.goBack();
  await panel.getByRole('link', { name: /Greenhouse · review/ }).click();
  await expect(page.getByRole('heading', { name: 'Greenhouse · review' }).first()).toBeVisible();
});

test('the words can be narrowed to one side, and read as a sorted list', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openWords(page);
  await page.getByRole('button', { name: 'The AI', exact: true }).click();
  await expect(cloud(page).getByRole('link', { name: /^garden,/ })).toHaveCount(0);
  await expect(cloud(page).getByRole('link', { name: 'plot, 89 chats, said 89 times' })).toBeVisible();
  await page.getByRole('button', { name: 'You', exact: true }).click();
  await expect(cloud(page).getByRole('link', { name: 'garden, 90 chats, said 100 times' })).toBeVisible();
  await expect(cloud(page).getByRole('link', { name: /^plot,/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Everyone', exact: true }).click();
  await page.getByRole('button', { name: 'List', exact: true }).click();
  const rows = page.getByRole('table', { name: 'Words' }).getByRole('row');
  await expect(rows).toHaveCount(60);
  await page.getByRole('button', { name: 'Word', exact: true }).click();
  await expect(rows.nth(1).getByRole('cell').first()).toHaveText('barrels');
  await page.getByLabel('Find a word').fill('green');
  await expect(rows).toHaveCount(2);
});

test('a hidden word stays hidden, and the list saves as a spreadsheet', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openWords(page);
  await cloud(page).getByRole('link', { name: /^record,/ }).click();
  await page.getByRole('button', { name: 'Hide this word' }).click();
  await expect(cloud(page).getByRole('link', { name: /^record,/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('58 words in 90 chats')).toBeVisible();

  await page.getByRole('button', { name: 'Export word cloud' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export word cloud' });
  await dialog.getByRole('radio', { name: 'CSV', exact: true }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download' }).click()]);
  const lines = (await readFile(await download.path(), 'utf8')).trim().split(/\r?\n/);
  expect(lines[0]).toMatch(/word,chats,times,by you,by the AI,first,last/);
  expect(lines).toHaveLength(59);
  expect(lines[1]).toMatch(/^garden,90,100,100,0,2026-05-\d\d,2026-08-\d\d$/);

  await page.getByRole('button', { name: 'Show 1 hidden word' }).click();
  await expect(page.getByText('59 words in 90 chats')).toBeVisible();
});

test('a page starts at its top, and Back returns to where you were', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openWords(page);
  await page.goBack();
  const pane = page.locator('.ys-desk-content');
  const top = () => pane.evaluate((el) => el.scrollTop);
  await pane.evaluate((el) => el.scrollTo(0, 400));
  await expect.poll(top).toBe(400);
  await openSection(page, 'Settings');
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
  expect(await top()).toBe(0);
  await page.goBack();
  await expect.poll(top).toBe(400);
});

test('the words can be seen as a graph, over time and as a list', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openWords(page);
  const views = page.getByRole('group', { name: 'Show as' });
  for (const [view, seen] of [
    ['Graph', page.getByRole('list', { name: 'Words and what they go with' })],
    ['Timeline', page.getByRole('table')],
    ['List', page.getByRole('table')],
  ] as const) {
    await views.getByRole('button', { name: view }).click();
    await expect(views.getByRole('button', { name: view })).toHaveAttribute('aria-pressed', 'true');
    await expect(seen.first()).toBeVisible();
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
  }
});
