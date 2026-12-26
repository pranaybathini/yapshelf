import { expect, test, type Page } from '@playwright/test';

const ground = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const theme = (page: Page, name: string) => page.getByRole('group', { name: 'Theme' }).filter({ visible: true }).getByRole('button', { name: `${name} theme` });

/** On a narrow screen the switch is in the menu. */
async function openMenu(page: Page) {
  const menu = page.locator('summary[aria-label="Menu"]');
  if (await menu.isVisible()) await menu.click();
}

test.describe('theme', () => {
  test('follows the device until the reader picks one', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await expect(page.locator('html')).not.toHaveAttribute('data-ys-theme');
    expect(await ground(page)).toBe('rgb(15, 19, 24)');
    await page.emulateMedia({ colorScheme: 'light' });
    expect(await ground(page)).toBe('rgb(244, 242, 234)');
    await openMenu(page);
    await expect(theme(page, 'Paper')).toHaveAttribute('aria-pressed', 'true');
  });

  test('light, paper and dark are three looks, and the choice is kept on every page', async ({ page }) => {
    await page.goto('/');
    await openMenu(page);
    const grounds = new Set<string>();
    for (const [name, value] of [['Light', 'light'], ['Paper', 'paper'], ['Dark', 'midnight']] as const) {
      await theme(page, name).click();
      await expect(page.locator('html')).toHaveAttribute('data-ys-theme', value);
      await expect(theme(page, name)).toHaveAttribute('aria-pressed', 'true');
      grounds.add(await ground(page));
    }
    expect(grounds.size).toBe(3);
    await page.goto('/blog/');
    await expect(page.locator('html')).toHaveAttribute('data-ys-theme', 'midnight');
    // The workspace opens in the same one.
    await page.goto('/app/');
    await expect(page.locator('html')).toHaveAttribute('data-ys-theme', 'midnight');
  });

  test('changes only the theme of what the workspace has saved', async ({ page }) => {
    await page.addInitScript(() => {
      if (!localStorage.getItem('yapshelf.appearance')) localStorage.setItem('yapshelf.appearance', JSON.stringify({ theme: 'paper', accent: 'rose', density: 'compact' }));
    });
    await page.goto('/');
    await openMenu(page);
    await theme(page, 'Light').click();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('yapshelf.appearance')!) as unknown)).toEqual({ theme: 'light', accent: 'rose', density: 'compact' });
  });
});
