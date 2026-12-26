import { expect, test, type Page } from '@playwright/test';

/** What the page asked of other hosts, what its security policy blocked, and what went wrong. */
function watch(page: Page): string[] {
  const faults: string[] = [];
  page.on('pageerror', (e) => faults.push(`error: ${e.message}`));
  page.on('console', (m) => {
    if (/Content Security Policy|violates/i.test(m.text())) faults.push(`blocked: ${m.text().slice(0, 200)}`);
  });
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith('http') && url.hostname !== '127.0.0.1') faults.push(`request: ${r.url()}`);
  });
  return faults;
}

test('the board draws, writes and reads Mermaid within the policy of the site', async ({ page }, info) => {
  const faults = watch(page);
  await page.goto('/app/#/diagrams');
  await page.getByRole('button', { name: 'New diagram' }).click();
  const board = page.locator('.excalidraw canvas.interactive');
  await expect(board).toBeVisible();
  const area = (await board.boundingBox())!;
  await page.keyboard.press('t');
  await page.mouse.click(area.x + area.width / 2, area.y + area.height / 2);
  await page.keyboard.type('Rain barrel');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Saved', { exact: true })).toBeAttached();
  // Its own typeface is there, not a replacement.
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => /Excalifont/.test(f.family) && f.status === 'loaded'))).toBe(true);

  if (info.project.name === 'desktop') {
    await page.getByRole('button', { name: 'More tools' }).click();
    await page.getByText('Mermaid to Excalidraw').click();
    const dialog = page.getByRole('dialog').filter({ hasText: 'Mermaid' });
    await dialog.getByRole('textbox').fill('flowchart LR\n  Gutter --> Barrel\n  Barrel --> Beds');
    await expect(dialog.locator('canvas')).toBeVisible();
    await dialog.getByRole('button', { name: /Insert/ }).click();
    await expect(dialog).toBeHidden();
  }
  await page.getByRole('link', { name: 'All diagrams' }).click();
  await page.getByLabel('Search diagrams').fill(info.project.name === 'desktop' ? 'gutter' : 'barrel');
  await expect(page.getByRole('list', { name: 'Your diagrams' }).getByRole('listitem')).toHaveCount(1);
  expect(faults).toEqual([]);
});

test('a note is written, read and found again', async ({ page }) => {
  const faults = watch(page);
  await page.goto('/app/#/notes/new');
  await page.getByLabel('Note title').fill('Shed');
  await page.getByLabel('Note text').fill('Paint it **green**.');
  await expect(page.getByText('Saved', { exact: true })).toBeAttached();
  await page.getByRole('button', { name: 'Read', exact: true }).click();
  await expect(page.locator('.ys-note__read strong')).toHaveText('green');
  await page.reload();
  await expect(page.getByLabel('Note title')).toHaveValue('Shed');
  expect(faults).toEqual([]);
});

test.describe('a first visit', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test('starts with the tour, and does not repeat it', async ({ page }) => {
    const faults = watch(page);
    await page.goto('/app/');
    await page.getByRole('button', { name: 'Open an empty shelf' }).click();
    const card = page.getByRole('dialog');
    await expect(card).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Escape');
    await expect(card).toBeHidden();
    await page.reload();
    await page.getByRole('button', { name: 'Open an empty shelf' }).click();
    await expect(page.getByRole('navigation', { name: 'Workspace' })).toBeVisible();
    await expect(card).toBeHidden();
    expect(faults).toEqual([]);
  });
});

test('a diagram that is wider than the board is shown whole when it opens', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'the size of the board is set here');
  await page.setViewportSize({ width: 1040, height: 800 });
  await page.goto('/app/');
  await page.getByRole('button', { name: 'Load demo data' }).click();
  await page.getByRole('navigation', { name: 'Workspace' }).waitFor();
  await page.goto('/app/#/diagrams');
  await page.getByRole('link', { name: /How a run gets/ }).first().click();
  await expect(page.locator('.reset-zoom-button')).toHaveText(/^[5-9]\d%$/);
});
