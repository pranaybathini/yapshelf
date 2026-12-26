import type { BrowserContext, Page } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chatgptPageHtml } from '@yapshelf/core/testing/data';
import { expect, importFile, importResult, launch, openFakePage, openSection, tabIdFor, test } from './fixtures';

const GARDEN = path.resolve(import.meta.dirname, '../../../docs/qa/fixtures/garden-demo.json');
const CHATGPT_URL = 'https://chatgpt.com/c/6759e1a2-3b4c-8000-9d1e-0f1a2b3c4d5e';
const FOLDER = 'My copies';
const LINK = 'https://images.openai.com/static-rsc-4/roses';

/**
 * No test can press the browser's folder window, so a private folder of the browser stands in for
 * it. Everything after the window is the real code writing real files.
 */
const standIn = (context: BrowserContext) =>
  context.addInitScript((name) => {
    if (location.protocol !== 'chrome-extension:') return;
    const picker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true });
    Object.assign(window, { showDirectoryPicker: picker });
  }, FOLDER);

type Files = Record<string, number[]>;

const readFolder = (page: Page): Promise<Files> =>
  page.evaluate(async (name) => {
    const files: Record<string, number[]> = {};
    const walk = async (dir: FileSystemDirectoryHandle, at: string) => {
      for await (const [key, handle] of (dir as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) {
        if (handle.kind === 'directory') await walk(handle as FileSystemDirectoryHandle, `${at}${key}/`);
        else files[at + key] = [...new Uint8Array(await (await (handle as FileSystemFileHandle).getFile()).arrayBuffer())];
      }
    };
    await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true }), '');
    return files;
  }, FOLDER);

const fillFolder = (page: Page, files: Files) =>
  page.evaluate(
    async ([name, all]) => {
      const root = await (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true });
      for (const [key, bytes] of Object.entries(all)) {
        const at = key.split('/');
        const file = at.pop()!;
        let dir = root;
        for (const part of at) dir = await dir.getDirectoryHandle(part, { create: true });
        const out = await (await dir.getFileHandle(file, { create: true })).createWritable();
        await out.write(new Uint8Array(bytes));
        await out.close();
      }
    },
    [FOLDER, files] as const,
  );

const chatsIn = (files: Files) => {
  const bytes = files['yapshelf-library.json'];
  return bytes ? (JSON.parse(new TextDecoder().decode(new Uint8Array(bytes))) as { conversations: unknown[] }).conversations.length : undefined;
};

async function openLibrary(context: BrowserContext): Promise<Page> {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const page = await context.newPage();
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/library.html`);
  return page;
}

test('removing the extension erases the library, and its folder brings everything back', async () => {
  const profile = mkdtempSync(path.join(tmpdir(), 'yapshelf-reinstall-'));
  let context = await launch(profile);
  try {
    await standIn(context);
    let page = await openLibrary(context);
    await importFile(page, GARDEN);
    await expect(importResult(page, 'garden-demo.json')).toBeVisible();
    // A picture kept with a chat, put where a save puts it.
    await page.evaluate(async (url) => {
      const open = indexedDB.open('threadkeep');
      const db = await new Promise<IDBDatabase>((resolve) => (open.onsuccess = () => resolve(open.result)));
      const at = db.transaction(['conversations', 'images'], 'readwrite');
      const chats = at.objectStore('conversations');
      const first = chats.getAll(null, 1);
      first.onsuccess = () => {
        const chat = (first.result as { id: string; messages: { content: string }[] }[])[0]!;
        chat.messages[1]!.content += `\n\n![roses](${url})`;
        chats.put(chat);
        at.objectStore('images').put({ conversationId: chat.id, url, type: 'image/png', bytes: new Uint8Array([1, 2, 3]), size: 3, savedAt: 5 });
      };
      await new Promise((resolve) => (at.oncomplete = resolve));
      db.close();
    }, LINK);
    await page.getByRole('region', { name: 'Backup folder' }).getByRole('button', { name: 'Choose a folder' }).click();
    await expect(page.getByRole('region', { name: 'Backup folder' })).toContainText('Connected');
    const files = await readFolder(page);
    expect(chatsIn(files)).toBe(90);
    expect(Object.keys(files).filter((name) => name.startsWith('yapshelf-pictures/'))).toHaveLength(1);

    // Really removed, as from chrome://extensions, then installed again.
    await page.evaluate(() => chrome.management.uninstallSelf({ showConfirmDialog: false })).catch(() => {});
    await context.close();
    context = await launch(profile);
    await standIn(context);
    page = await openLibrary(context);
    await expect(page.getByRole('heading', { level: 1, name: /A quiet place/ })).toBeVisible();
    await fillFolder(page, files);

    await page.getByRole('button', { name: 'Bring back my library' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Brought back 90 chats and 1 picture' })).toBeVisible();
    await openSection(page, 'Insights');
    await expect(page.getByRole('main')).toContainText('90');
    const after = await readFolder(page);
    expect(chatsIn(after)).toBe(90);
    expect(Object.keys(after).sort()).toEqual(Object.keys(files).sort());
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
  }
});

test('a chat saved while the library is closed reaches the folder too', async ({ context, worker, extensionId }) => {
  await standIn(context);
  const library = await openLibrary(context);
  await openSection(library, 'Settings');
  await library.getByRole('region', { name: 'Backup folder' }).getByRole('button', { name: 'Choose a folder' }).click();
  await expect(library.getByRole('region', { name: 'Backup folder' })).toContainText('Connected');
  expect(chatsIn(await readFolder(library))).toBe(0);
  await library.close();

  await openFakePage(context, CHATGPT_URL, chatgptPageHtml());
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${await tabIdFor(worker, CHATGPT_URL)}`);
  await popup.getByTestId('save-button').click();
  await expect(popup.getByTestId('save-result')).toContainText('Saved: 2 messages');
  await expect.poll(async () => chatsIn(await readFolder(popup)), { timeout: 10_000 }).toBe(1);
});
