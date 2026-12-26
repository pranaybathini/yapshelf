import { test, expect, openSection } from './fixtures';
test('keeps manual Markdown, links and attached images offline across a reload', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openSection(page, 'Library');
  await page.getByRole('button', { name: 'Recovery' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Add excerpt' }).click();
  await dialog.getByLabel('Markdown').fill('## Cloud atlas\n\n[Reference](https://example.org/cloud)\n\n**Cumulus**');
  await dialog
    .getByLabel('Attach text or images')
    .setInputFiles({
      name: 'sky.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
        'base64',
      ),
    });
  await dialog.getByRole('button', { name: 'Save locally' }).click();
  await expect(dialog.getByText('Saved excerpt', { exact: false })).toBeVisible();
  await dialog.getByRole('link', { name: 'Read excerpt' }).click();
  await expect(page.getByRole('article')).toBeVisible();
  await page.reload();
  const reader = page.getByRole('article');
  await expect(reader.getByRole('heading', { level: 2, name: 'Cloud atlas' })).toBeVisible();
  await expect(reader.getByRole('link', { name: 'Reference' })).toHaveAttribute('href', 'https://example.org/cloud');
  await expect(reader.getByRole('img', { name: 'sky.png' })).toHaveAttribute('src', /^blob:/);
  await page.getByRole('button', { name: 'Save report' }).click();
  await expect(dialog.getByText(/1\/1 images offline/)).toBeVisible();
});

test('verifies an offline project handoff from Settings', async ({ openLibrary }) => {
  const page = await openLibrary();
  await openSection(page, 'Projects');
  await page.getByRole('button', { name: 'New project' }).first().click();
  await page.getByLabel('Name', { exact: true }).fill('Archive');
  await page.getByRole('button', { name: 'Create project' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export offline handoff' }).click();
  const path = await (await download).path();
  await openSection(page, 'Settings');
  await page.getByLabel('Choose a handoff file').setInputFiles(path);
  await expect(page.getByRole('status').filter({ hasText: 'The file is complete and unchanged. Nothing was imported.' })).toBeVisible();
});
