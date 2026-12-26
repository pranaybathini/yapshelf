import { expect, test, type Page } from '@playwright/test';

const net = (page: Page) => page.locator('canvas.scene__net');
/** The net as it is right now. */
const picture = (page: Page) => net(page).evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
/** How many points of the canvas have colour. */
const painted = (page: Page) =>
  net(page).evaluate((canvas: HTMLCanvasElement) => canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.filter((value, i) => i % 4 === 3 && value > 0).length);

test.describe('the first screen', () => {
  test('the sample library is on the laptop and both arrangements work there', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const screen = page.locator('.hero .laptop__screen');
    // There is one drawing for a laptop and one for a phone. This is the one that is shown.
    const drawing = screen.locator('.hero-graph__picture:visible');
    await expect(drawing.getByRole('option')).toHaveCount(28);
    await expect(screen.getByRole('button', { name: 'By topic' })).toHaveAttribute('aria-pressed', 'true');
    await expect(drawing.getByText('Trail app', { exact: true })).toBeVisible();
    await screen.getByRole('button', { name: 'By app' }).click();
    await expect(drawing.getByText('Perplexity', { exact: true })).toBeVisible();
    // Everything in the picture stays on the screen of the laptop.
    const inside = await drawing.evaluate((el) => {
      const edge = el.closest('.laptop__screen')!.getBoundingClientRect();
      return [...el.querySelectorAll('rect.app-ink, text')].every((part) => {
        const box = part.getBoundingClientRect();
        return box.left >= edge.left && box.right <= edge.right && box.top >= edge.top && box.bottom <= edge.bottom;
      });
    });
    expect(inside).toBe(true);
  });

  test('the net moves at first, comes to rest and wakes with the pointer', async ({ page, isMobile }) => {
    await page.goto('/');
    await expect.poll(() => painted(page)).toBeGreaterThan(1000);
    const first = await picture(page);
    await expect.poll(() => picture(page)).not.toBe(first);
    await page.waitForTimeout(5500);
    const rest = await picture(page);
    await page.waitForTimeout(400);
    expect(await picture(page)).toBe(rest);
    if (isMobile) return;
    await page.mouse.move(300, 300);
    await page.mouse.move(700, 200);
    await expect.poll(() => picture(page)).not.toBe(rest);
  });

  test('has a ground and a net of its own in each theme', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect.poll(() => painted(page)).toBeGreaterThan(300);
    const grounds = new Set<string>();
    const nets = new Set<string>();
    for (const theme of ['light', 'paper', 'midnight']) {
      await page.evaluate((name) => document.documentElement.setAttribute('data-ys-theme', name), theme);
      await expect.poll(async () => nets.has(await picture(page))).toBe(false);
      nets.add(await picture(page));
      grounds.add(await page.locator('.scene').evaluate((el) => getComputedStyle(el).backgroundColor));
    }
    expect(nets.size).toBe(3);
    expect(grounds).toEqual(new Set(['rgb(245, 248, 255)', 'rgb(250, 249, 246)', 'rgb(13, 18, 32)']));
  });

  test('the net is a still picture when the device asks for less motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect.poll(() => painted(page)).toBeGreaterThan(1000);
    const first = await picture(page);
    await page.mouse.move(300, 300);
    await page.waitForTimeout(500);
    expect(await picture(page)).toBe(first);
  });
});
