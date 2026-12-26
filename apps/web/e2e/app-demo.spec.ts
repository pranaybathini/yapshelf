import { expect, test, type Page } from '@playwright/test';

const DEMO_COUNT = 28;

async function openSection(page: Page, name: string) {
  const nav = page.getByRole('navigation', { name: 'Workspace' });
  // On a phone the links are in a sheet behind the Menu button.
  await nav.waitFor({ state: 'visible' });
  const menu = nav.getByRole('button', { name: 'Menu' });
  if (await menu.isVisible()) await menu.click();
  await nav.getByRole('link', { name, exact: true }).click();
}

async function loadDemo(page: Page) {
  await page.goto('/app/');
  await page.getByRole('button', { name: 'Load demo data' }).click();
  await expect(page.getByRole('navigation', { name: 'Workspace' })).toBeVisible();
}

test.describe('web workspace', () => {
  test('loads demo data into the workspace, keeps it across reloads, and removes it', async ({ page, baseURL }) => {
    const foreign: string[] = [];
    page.on('request', (req) => {
      const url = new URL(req.url());
      if (url.protocol.startsWith('http') && url.origin !== new URL(baseURL!).origin) foreign.push(req.url());
    });
    await page.goto('/app/');
    await expect(page.getByRole('heading', { name: 'Start your shelf' })).toBeVisible();

    await page.getByRole('button', { name: 'Load demo data' }).click();
    await expect(page.getByText('You are looking at demo data.')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Workspace' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Your library' })).toBeVisible();
    // One main landmark: the workspace's.
    await expect(page.getByRole('main')).toHaveCount(1);

    await openSection(page, 'Library');
    await expect(page.getByRole('listbox', { name: 'Conversations' })).toBeVisible();
    await expect(page.getByText(`${DEMO_COUNT} conversations`, { exact: true })).toBeVisible();
    await page.getByRole('listbox', { name: 'Conversations' }).getByRole('option').first().click();
    // Narrow windows keep the side panel closed until it is asked for.
    const panelToggle = page.getByRole('button', { name: /conversation panel/ });
    if ((await panelToggle.getAttribute('aria-pressed')) !== 'true') await panelToggle.click();
    await expect(page.getByRole('complementary', { name: 'Conversation panel' })).toBeVisible();
    // The workspace, its fonts and the conversation's Markdown load nothing from other hosts.
    expect(foreign).toEqual([]);

    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Workspace' })).toBeVisible();
    // The address is kept, so the same conversation is still open; the library behind it is intact.
    await openSection(page, 'Library');
    await expect(page.getByText(`${DEMO_COUNT} conversations`, { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Remove demo data' }).click();
    await expect(page.getByRole('heading', { name: 'Start your shelf' })).toBeVisible();
    await expect(page.getByText('Demo data removed')).toBeVisible();
  });

  test('searches the demo library from the keyboard and opens a result', async ({ page }) => {
    await loadDemo(page);
    await page.keyboard.press('/');
    const search = page.getByRole('searchbox', { name: 'Search' });
    await expect(search).toBeFocused();
    await search.fill('quartz');
    const result = page.getByRole('link', { name: /Countertops/ }).first();
    await expect(result).toBeVisible();
    await result.click();
    await expect(page.getByRole('heading', { level: 1, name: /Countertops/ })).toBeVisible();
  });

  test('imports a Claude export chosen from disk', async ({ page }) => {
    await page.goto('/app/');
    const exportJson = JSON.stringify([
      {
        uuid: '7d7d7d7d-4b5a-4968-8778-695a4b3c2d1e',
        name: 'Imported in the browser',
        created_at: '2026-12-01T10:00:00Z',
        updated_at: '2026-12-01T10:05:00Z',
        chat_messages: [
          { uuid: 'a1', sender: 'human', text: 'Hello', created_at: '2026-12-01T10:00:00Z' },
          { uuid: 'a2', sender: 'assistant', text: 'Hi there', created_at: '2026-12-01T10:01:00Z' },
        ],
      },
    ]);
    await page.getByLabel('Choose an export or backup file').setInputFiles({
      name: 'conversations.json',
      mimeType: 'application/json',
      buffer: Buffer.from(exportJson),
    });
    await expect(page.getByText(/From the Claude export: 1 new/)).toBeVisible();
    await openSection(page, 'Library');
    await expect(page.getByText('1 conversation', { exact: true })).toBeVisible();
    await page.getByRole('listbox', { name: 'Conversations' }).getByRole('option', { name: /Imported in the browser/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Imported in the browser' })).toBeVisible();
  });

  test('the page never scrolls past the workspace', async ({ page }) => {
    await loadDemo(page);
    for (const route of ['export', 'settings', 'insights', 'connections']) {
      await page.goto(`/app/#/${route}`);
      await expect(page.getByRole('main')).toBeVisible();
      await page.mouse.move(400, 300);
      await page.mouse.wheel(0, 4000);
      const overflow = await page.evaluate(() => ({ extra: document.documentElement.scrollHeight - innerHeight, y: scrollY }));
      expect(overflow, route).toEqual({ extra: 0, y: 0 });
    }
  });

  test('offers backup and folder sync for MCP in Settings', async ({ page }) => {
    await loadDemo(page);
    await openSection(page, 'Settings');
    await expect(page.getByRole('heading', { name: 'Backup folder' })).toBeVisible();
    // Chromium has the File System Access API, so the web workspace offers the shared controller.
    await expect(page.getByRole('button', { name: 'Choose a folder', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Export backup/ })).toBeVisible();
  });
});
