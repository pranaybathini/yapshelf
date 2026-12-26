import { resolve } from 'node:path';
import { expect, importFile, importResult, openSection, test } from './fixtures';

test('library pickers cancel, commit and keep the selected sort', async ({ openLibrary }) => {
  const page = await openLibrary();
  await importFile(page, resolve(import.meta.dirname, '../../../docs/qa/fixtures/garden-demo.json'));
  await expect(importResult(page, 'garden-demo.json')).toBeVisible();
  await openSection(page, 'Library');
  const sort = page.getByRole('combobox', { name: 'Sort by' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await sort.click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(sort).toHaveValue('updated');
  await sort.click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(sort).toHaveValue('messages');
});

test('popup theme picker retains focus after dismissal in a narrow viewport', async ({ context, extensionId }) => {
  const page = await context.newPage();
  await page.setViewportSize({ width: 380, height: 520 });
  await page.goto(`chrome-extension://${extensionId}/popup.html`);
  const theme = page.getByRole('combobox', { name: 'Theme' });
  await theme.selectOption('midnight');
  await theme.click();
  await page.keyboard.press('Escape');
  await expect(theme).toHaveValue('midnight');
  await expect(theme).toBeFocused();
});

test('brief dropdown selections wrap inside the dialog on narrow screens', async ({ openLibrary }) => {
  const page = await openLibrary();
  await importFile(page, resolve(import.meta.dirname, '../../../docs/qa/fixtures/garden-demo.json'));
  await expect(importResult(page, 'garden-demo.json')).toBeVisible();
  await openSection(page, 'Library');
  await page.setViewportSize({ width: 380, height: 670 });
  await page.getByRole('button', { name: /Brief \(0\)/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Passage brief' });
  await expect(dialog).toBeVisible();
  const select = dialog.getByRole('combobox', {name: 'Add conversation'});
  await select.selectOption({ index: 1 });
  const row = dialog.locator('.ys-brief-selections li');
  await row.locator('span').first().evaluate(el => { el.textContent = 'LongTitle'.repeat(20); });
  expect(await row.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await row.getByRole('button').click();
  await expect(row).toHaveCount(0);
});

test('reader sidebars retain open and closed states across reloads', async ({ openLibrary }) => {
  const page = await openLibrary();
  await importFile(page, resolve(import.meta.dirname, '../../../docs/qa/fixtures/garden-demo.json'));
  await expect(importResult(page, 'garden-demo.json')).toBeVisible();
  await openSection(page, 'Library');
  await page.getByRole('listbox', { name: 'Conversations' }).getByRole('option').first().click();
  const toggle = (name: string) => page.getByRole('button', { name, exact: true });
  await toggle('Expand sidebar').click();
  await toggle('Hide conversation panel').click();
  await page.reload();
  await expect(toggle('Collapse sidebar')).toBeVisible();
  await toggle('Show conversation panel').click();
  await toggle('Collapse sidebar').click();
  await page.reload();
  await expect(toggle('Show sidebar')).toBeVisible();
  await expect(toggle('Hide conversation panel')).toBeVisible();
});

test('the skip link can be read when the keyboard reaches it', async ({ openLibrary }) => {
  const page = await openLibrary();
  await page.reload();
  await expect(page.getByRole('main')).toBeVisible();
  await page.keyboard.press('Tab');
  const link = page.getByRole('link', { name: 'Skip to content' });
  await expect(link).toBeFocused();
  const [text, background] = await link.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
  expect(text).not.toBe(background);
});
