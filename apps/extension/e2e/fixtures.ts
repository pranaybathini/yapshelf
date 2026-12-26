import { test as base, chromium, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const EXTENSION_PATH = path.resolve(import.meta.dirname, '../.output/chrome-mv3');

/** Starts Chromium on a profile with the built extension in it. The tour of a new library is off unless a test asks for it. */
export async function launch(userDataDir: string, { tour = false } = {}): Promise<BrowserContext> {
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: process.env.CHROME_PATH ? undefined : 'chromium',
    executablePath: process.env.CHROME_PATH || undefined,
    headless: process.env.HEADED ? false : true,
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
    args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking'],
  });
  // Block every real network request: tests must not reach any site.
  await context.route(/^https?:\/\//, (route) => route.abort('blockedbyclient'));
  if (!tour) {
    await context.addInitScript(() => {
      if (location.protocol === 'chrome-extension:') localStorage.setItem('yapshelf.tour', '1');
    });
  }
  return context;
}

/**
 * Loads the built extension into a fresh Chromium profile. Set CHROME_PATH to use a
 * specific Chrome for Testing binary; otherwise Playwright's Chromium is used.
 * Requests to chatgpt.com and claude.ai are answered by the tests themselves, so the
 * real sites are never contacted.
 */
export const test = base.extend<{
  context: BrowserContext;
  extensionId: string;
  worker: Worker;
  openLibrary: () => Promise<Page>;
}>({
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    const userDataDir = mkdtempSync(path.join(tmpdir(), 'yapshelf-e2e-'));
    const context = await launch(userDataDir);
    await use(context);
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  },
  worker: async ({ context }, use) => {
    let [worker] = context.serviceWorkers();
    worker ??= await context.waitForEvent('serviceworker');
    await use(worker);
  },
  extensionId: async ({ worker }, use) => {
    await use(new URL(worker.url()).host);
  },
  openLibrary: async ({ context, extensionId }, use) => {
    await use(async () => {
      const page = await context.newPage();
      await page.goto(`chrome-extension://${extensionId}/library.html`);
      return page;
    });
  },
});

export const expect = test.expect;

/** Opens a section of the workspace from its sidebar. */
export async function openSection(page: Page, name: string): Promise<void> {
  // Search has no sidebar link any more: the launcher and the `/` key are the one way in.
  if (name === 'Search') {
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    await page.keyboard.press('/');
    return;
  }
  const nav = page.getByRole('navigation', { name: 'Workspace' });
  // In a narrow window the links are in a sheet behind the Menu button.
  await nav.waitFor({ state: 'visible' });
  const menu = nav.getByRole('button', { name: 'Menu' });
  if (await menu.isVisible()) await menu.click();
  await nav.getByRole('link', { name, exact: true }).click();
}

/** Imports a file from the workspace's Settings page. */
export async function importFile(page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
  await openSection(page, 'Settings');
  // Home's empty state has an input with the same name; wait until Settings has replaced it.
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await page.getByLabel('Choose a file to import').setInputFiles(file);
}

/** The result shown under the import button once a file is in. */
export function importResult(page: Page, fileName: string) {
  return page.getByRole('status').filter({ hasText: `Imported ${fileName}` });
}

/** Serves a fixed HTML page at `url` and returns the opened tab. */
export async function openFakePage(context: BrowserContext, url: string, html: string): Promise<Page> {
  const page = await context.newPage();
  await page.route(url, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: html }));
  await page.goto(url);
  return page;
}

/**
 * The browser's id for the tab showing `url`. Headless Chrome does not always share tab
 * URLs with extensions, so this asks each tab's content script where it is.
 */
export async function tabIdFor(worker: Worker, url: string): Promise<number> {
  return worker.evaluate(async (u) => {
    const target = new URL(u);
    for (const tab of await chrome.tabs.query({})) {
      if (tab.id === undefined) continue;
      if (tab.url === u) return tab.id;
      const probe = await chrome.tabs.sendMessage(tab.id, { type: 'tk:probe' }).catch(() => null);
      const id = target.pathname.split('/').pop();
      if (probe && probe.conversationId === id) return tab.id;
    }
    throw new Error(`No tab for ${u}`);
  }, url);
}
