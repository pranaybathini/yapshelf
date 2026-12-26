import { expect, test, type Page } from '@playwright/test';

const graphOf = (page: Page) => page.locator('.live-graph');
const placesOf = (page: Page) => page.locator('.live-graph__dot').evaluateAll((dots) => dots.map((d) => d.getAttribute('transform')).join());

/** Waits until nothing moves any more and gives the places of the dots. */
async function atRest(page: Page): Promise<string> {
  let before = '';
  await expect(async () => {
    const now = await placesOf(page);
    const same = now === before;
    before = now;
    expect(same).toBe(true);
  }).toPass({ intervals: [150], timeout: 15_000 });
  return before;
}

test.describe('the graph on the home page', () => {
  test('puts a chosen chat in the middle with what belongs with it', async ({ page }) => {
    await page.goto('/');
    const graph = graphOf(page);
    await graph.scrollIntoViewIfNeeded();
    await expect(graph.getByText('6 connections')).toBeVisible();
    await graph.getByRole('button', { name: /^Ten weeks to a half marathon/ }).click();
    await expect(graph.getByRole('option', { name: /^Ten weeks to a half marathon/ })).toHaveAttribute('aria-selected', 'true');
    await atRest(page);
    const [stage, dot] = await Promise.all([graph.locator('.live-graph__stage').boundingBox(), graph.locator('[data-chosen] .live-graph__mark').boundingBox()]);
    expect(Math.abs(dot!.x + dot!.width / 2 - (stage!.x + stage!.width / 2))).toBeLessThan(3);
    expect(Math.abs(dot!.y + dot!.height / 2 - (stage!.y + stage!.height / 2))).toBeLessThan(3);
    // One that belongs with it is chosen in the picture itself.
    const near = graph.locator('[data-near][data-node]').first();
    const name = (await near.getAttribute('aria-label'))!.split(',')[0]!;
    await near.locator('.live-graph__mark').click();
    await expect(graph.locator('.live-graph__title')).toHaveText(name);
  });

  test('shows all of them as a sphere that turns, comes to rest and can be turned by hand', async ({ page }) => {
    await page.goto('/');
    const graph = graphOf(page);
    await graph.scrollIntoViewIfNeeded();
    await graph.getByRole('button', { name: 'Show all' }).click();
    await expect(graph.getByText('All 28 chats')).toBeVisible();
    await page.waitForTimeout(1200);
    const turning = await placesOf(page);
    await page.waitForTimeout(400);
    expect(await placesOf(page)).not.toBe(turning);
    const resting = await atRest(page);
    const stage = (await graph.locator('.live-graph__stage').boundingBox())!;
    await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2);
    await page.mouse.down();
    await page.mouse.move(stage.x + stage.width / 2 + 90, stage.y + stage.height / 2 + 10, { steps: 6 });
    await page.mouse.up();
    expect(await placesOf(page)).not.toBe(resting);
    // The end of a drag chooses nothing.
    await expect(graph.getByText('All 28 chats')).toBeVisible();
    await graph.getByRole('button', { name: /^Kitchen renovation/ }).click();
    await expect(graph.getByText('6 chats about the same thing, whichever app they came from.')).toBeVisible();
  });

  test('works from the keyboard and finds a chat by its name', async ({ page }) => {
    await page.goto('/');
    const graph = graphOf(page);
    const stage = graph.getByRole('listbox');
    await stage.focus();
    await page.keyboard.press('ArrowRight');
    const active = (await stage.getAttribute('aria-activedescendant'))!;
    const name = (await page.locator(`#${active}`).getAttribute('aria-label'))!.split(',')[0]!;
    await page.keyboard.press('Enter');
    await expect(graph.locator('.live-graph__title')).toHaveText(name);
    await page.keyboard.press('Escape');
    await expect(graph.getByText('All 28 chats')).toBeVisible();
    await graph.getByRole('searchbox').fill('elevation');
    await graph.getByRole('button', { name: /^Elevation gain looks too high/ }).click();
    await expect(graph.locator('.live-graph__title')).toHaveText('Elevation gain looks too high');
  });

  test('moves nothing by itself when the device asks for less motion', async ({ browser }) => {
    const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
    await page.goto('/');
    await graphOf(page).getByRole('button', { name: 'Show all' }).click();
    await page.waitForTimeout(100);
    const at = await placesOf(page);
    await page.waitForTimeout(700);
    expect(await placesOf(page)).toBe(at);
    await page.context().close();
  });
});

test('the notes on the home page can be read, ticked, written in and followed', async ({ page }) => {
  await page.goto('/');
  const notes = page.locator('.notes-demo');
  await notes.scrollIntoViewIfNeeded();
  const todo = notes.getByRole('checkbox', { name: /Measure one offline region/ });
  await todo.check();
  await notes.getByRole('button', { name: 'Write' }).click();
  const editor = notes.getByRole('textbox');
  await expect(editor).toHaveValue(/- \[x\] Measure one offline region/);
  await editor.press('ControlOrMeta+End');
  await editor.pressSequentially('\n\nOne more **line**');
  await notes.getByRole('button', { name: 'Read', exact: true }).click();
  await expect(notes.locator('strong', { hasText: 'line' })).toBeVisible();
  await notes.getByRole('link', { name: 'Offline route storage' }).click();
  await expect(notes.getByText('A chat from Claude')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test('a link to the connector opens the part for Claude Code', async ({ page }) => {
  await page.goto('/mcp/#connector');
  await expect(page.getByRole('link', { name: 'Download yapshelf-mcp.mjs' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Download yapshelf.mcpb' })).toBeHidden();
  await page.getByRole('button', { name: 'Codex', exact: true }).click();
  await expect(page.getByText('codex mcp add yapshelf')).toBeVisible();
  await expect(page.getByText('claude mcp add yapshelf')).toBeHidden();
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });

  test('the pages still say everything', async ({ page }) => {
    await page.goto('/mcp/');
    await expect(page.getByText('Take a position every 3 to 5 seconds instead.')).toBeVisible();
    await expect(page.getByText('claude mcp add yapshelf')).toBeVisible();
    await expect(page.getByText('codex mcp add yapshelf')).toBeVisible();
    await page.goto('/');
    await expect(page.locator('.live-graph').getByText('6 connections')).toBeVisible();
    await expect(page.locator('.notes-demo img').first()).toBeAttached();
  });
});
