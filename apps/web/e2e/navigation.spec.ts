import { expect, test } from '@playwright/test';

test.describe('site navigation', () => {
  test('every request stays on this site', async ({ page, baseURL }) => {
    const foreign: string[] = [];
    page.on('request', (req) => {
      const url = new URL(req.url());
      if (url.protocol.startsWith('http') && url.origin !== new URL(baseURL!).origin) foreign.push(req.url());
    });
    for (const path of ['/', '/features/', '/mcp/', '/docs/', '/docs/mcp/', '/privacy/', '/app/']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
    }
    expect(foreign).toEqual([]);
  });

  test('header links lead to each page, with one h1 each', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    // On narrow screens the links sit behind the Menu disclosure.
    const menu = page.locator('summary[aria-label="Menu"]');
    if (await menu.isVisible()) await menu.click();
    const nav = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
    await nav.getByRole('link', { name: 'Features' }).click();
    await expect(page).toHaveURL(/\/features\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('What YapShelf does');
    await expect(page).toHaveTitle('Features · YapShelf');
  });

  test('docs sidebar and pager move between guides', async ({ page }) => {
    await page.goto('/docs/');
    const sidebar = page.getByRole('navigation', { name: 'Documentation' });
    await sidebar.getByRole('link', { name: 'MCP server' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Set up the MCP server');
    await expect(sidebar.getByRole('link', { name: 'MCP server' })).toHaveAttribute('aria-current', 'page');
    await page.getByRole('link', { name: /Next/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Backup, export and folder sync');
  });

  test('skip link moves focus to the content', async ({ page }) => {
    await page.goto('/how-it-works/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main$/);
  });

  test('pages do not scroll sideways at 360px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const path of ['/', '/features/', '/how-it-works/', '/mcp/', '/docs/knowledge/', '/privacy/', '/app/']) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });

  test('the 404 page offers ways back', async ({ page }) => {
    await page.goto('/404.html');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page is not on the shelf');
    await expect(page.getByRole('link', { name: 'Go to the home page' })).toBeVisible();
  });

  test('copy buttons copy code samples', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/mcp/');
    await page.getByRole('button', { name: 'Copy' }).first().click();
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  });
});
