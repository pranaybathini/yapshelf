import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, launch, test as base } from './fixtures';

const test = base.extend({
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    const profile = mkdtempSync(path.join(tmpdir(), 'yapshelf-tour-'));
    const context = await launch(profile, { tour: true });
    await use(context);
    await context.close();
    rmSync(profile, { recursive: true, force: true });
  },
});

test('a new library is shown around once, from the keyboard, on a wide window and a phone', async ({ openLibrary }) => {
  const page = await openLibrary();
  const card = page.getByRole('dialog');
  await expect(card).toBeVisible();
  const seen: string[] = [];
  for (let step = 0; step < 20; step++) {
    const title = await card.getByRole('heading').first().innerText();
    seen.push(title);
    if (step === 4) await page.setViewportSize({ width: 375, height: 700 });
    // The whole card can be read at either size.
    await expect
      .poll(() => card.evaluate((el) => ((r) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight)(el.getBoundingClientRect())))
      .toBe(true);
    if (await card.getByRole('button', { name: 'Done' }).isVisible()) break;
    await page.keyboard.press('ArrowRight');
    await expect(card.getByRole('heading').first()).not.toHaveText(title);
  }
  expect(seen).toHaveLength(11);
  expect(new Set(seen).size).toBe(11);
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  await expect(card).toBeHidden();
  await page.goto(`${page.url().split('#')[0]}#/settings`);
  await page.getByRole('button', { name: 'Show me around' }).click();
  await expect(card).toBeVisible();
});
