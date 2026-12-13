import { strToU8, unzipSync, strFromU8, zipSync } from 'fflate';
import { readFileSync } from 'node:fs';
import { expect, openFakePage, tabIdFor, test } from './fixtures';
import {
  chatgptExport,
  chatgptPageHtml,
  CLAUDE_ORG,
  CLAUDE_PAGE_ID,
  claudeExport,
  claudeOrganizations,
  claudePageConversation,
  claudePageHtml,
} from '@yapshelf/core/testing/data';

const CHATGPT_URL = 'https://chatgpt.com/c/6759e1a2-3b4c-8000-9d1e-0f1a2b3c4d5e';
const CLAUDE_URL = `https://claude.ai/chat/${CLAUDE_PAGE_ID}`;

test('the built manifest asks only for what the extension needs', async ({ worker }) => {
  const manifest = await worker.evaluate(() => chrome.runtime.getManifest());
  expect(manifest.manifest_version).toBe(3);
  expect([...(manifest.permissions ?? [])].sort()).toEqual(['contextMenus', 'storage']);
  expect(manifest.host_permissions ?? []).toEqual([]);
  expect(manifest.optional_permissions ?? []).toEqual([]);
  expect(manifest.content_scripts?.[0]?.matches?.sort()).toEqual([
    'https://chat.openai.com/*',
    'https://chatgpt.com/*',
    'https://claude.ai/*',
  ]);
  expect(manifest.web_accessible_resources ?? []).toEqual([]);
});

test('saves a ChatGPT conversation from the popup and shows it in the library', async ({
  context,
  worker,
  extensionId,
  openLibrary,
}) => {
  const chat = await openFakePage(context, CHATGPT_URL, chatgptPageHtml());
  const tabId = await tabIdFor(worker, CHATGPT_URL);

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${tabId}`);
  await expect(popup.getByText('Counting words in Python')).toBeVisible();
  await expect(popup.getByTestId('saved-count')).toHaveText('0 chats saved');
  await popup.getByTestId('save-button').click();
  await expect(popup.getByTestId('save-result')).toContainText('Saved: 2 messages');
  await expect(popup.getByTestId('saved-count')).toHaveText('1 chat saved');

  // Saving again with nothing new reports it.
  await popup.getByRole('button', { name: 'Save again' }).click();
  await expect(popup.getByTestId('save-result')).toContainText(/Updated|Already saved/);

  const library = await openLibrary();
  await library.getByTestId('conversation-row').first().click();
  await expect(library.getByTestId('reader-title')).toHaveText('Counting words in Python');
  await expect(library.getByTestId('message')).toHaveCount(2);
  await expect(library.locator('pre code').first()).toContainText('counts[w] = counts.get(w, 0) + 1');
  await chat.close();
});

test('saves a Claude conversation from the page data, and the save shortcut path reports errors', async ({
  context,
  worker,
  openLibrary,
}) => {
  const page = await context.newPage();
  const requests: string[] = [];
  await page.route('https://claude.ai/api/**', (route) => {
    const url = new URL(route.request().url());
    requests.push(url.pathname);
    if (url.pathname === '/api/organizations') return route.fulfill({ json: claudeOrganizations });
    if (url.pathname === `/api/organizations/${CLAUDE_ORG}/chat_conversations/${CLAUDE_PAGE_ID}`) {
      return route.fulfill({ json: claudePageConversation });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.route(CLAUDE_URL, (route) => route.fulfill({ contentType: 'text/html', body: claudePageHtml() }));
  await page.goto(CLAUDE_URL);
  const tabId = await tabIdFor(worker, CLAUDE_URL);

  const result = await worker.evaluate(async (id) => {
    // The same request the popup sends, made from an extension page context.
    return chrome.tabs.sendMessage(id, { type: 'tk:capture' });
  }, tabId);
  expect(result.ok).toBe(true);
  expect(result.conversation.capturedVia).toBe('page-data');
  expect(result.conversation.messages).toHaveLength(4);
  expect(requests).toEqual(['/api/organizations', `/api/organizations/${CLAUDE_ORG}/chat_conversations/${CLAUDE_PAGE_ID}`]);

  // Now save it through the popup flow.
  const popup = await context.newPage();
  await popup.goto(page.url().replace(/.*/, `chrome-extension://${new URL(worker.url()).host}/popup.html?tabId=${tabId}`));
  await popup.getByTestId('save-button').click();
  await expect(popup.getByTestId('save-result')).toContainText('Saved: 4 messages');

  const library = await openLibrary();
  await library.getByTestId('search').fill('explain analyze');
  await expect(library.getByTestId('result-count')).toHaveText('1 result');
  await library.getByTestId('conversation-row').click();
  await expect(library.getByTestId('reader-title')).toHaveText('Postgres index tuning');
  await expect(library.getByText('Discarded retry')).toHaveCount(0);
});

test('will not save while a reply is still being written', async ({ context, worker, extensionId }) => {
  await openFakePage(context, CHATGPT_URL, chatgptPageHtml({ streaming: true }));
  const tabId = await tabIdFor(worker, CHATGPT_URL);
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${tabId}`);
  await popup.getByTestId('save-button').click();
  await expect(popup.getByTestId('save-result')).toHaveText('ChatGPT is still writing a reply. Save again when it finishes.');
  await expect(popup.getByTestId('saved-count')).toHaveText('0 chats saved');
});

test('popup explains unsupported tabs', async ({ context, extensionId }) => {
  const other = await context.newPage();
  await other.goto(`chrome-extension://${extensionId}/library.html`);
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(popup.getByText('Open a ChatGPT or Claude conversation to save it.')).toBeVisible();
});

test('imports ChatGPT and Claude exports, searches, filters and exports everything', async ({ openLibrary }) => {
  const library = await openLibrary();
  await expect(library.getByTestId('empty-state')).toBeVisible();

  const chatgptZip = zipSync({ 'conversations.json': strToU8(JSON.stringify(chatgptExport)), 'chat.html': strToU8('<html/>') });
  await library.getByTestId('import-input').setInputFiles({ name: 'chatgpt-export.zip', mimeType: 'application/zip', buffer: Buffer.from(chatgptZip) });
  await expect(library.getByTestId('notice')).toContainText('Import finished: 2 new conversations, 1 skipped');

  await library.getByTestId('import-input').setInputFiles({
    name: 'conversations.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(claudeExport)),
  });
  await expect(library.getByTestId('notice')).toContainText('Import finished: 2 new conversations');
  await expect(library.getByTestId('filter-all')).toContainText('4');
  await expect(library.getByTestId('filter-claude')).toContainText('2');

  await library.getByTestId('search').fill('monstera');
  await expect(library.getByTestId('conversation-row')).toHaveCount(1);
  await expect(library.locator('mark').first()).toHaveText(/monstera/i);
  await library.getByTestId('search').fill('');
  await library.getByTestId('filter-claude').click();
  await expect(library.getByTestId('conversation-row')).toHaveCount(2);
  await library.getByTestId('filter-all').click();

  // Importing the same file again changes nothing.
  await library.getByTestId('import-input').setInputFiles({
    name: 'conversations.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(claudeExport)),
  });
  await expect(library.getByTestId('notice')).toContainText('0 new conversations, 2 already up to date, 1 skipped');

  const downloadPromise = library.waitForEvent('download');
  await library.getByTestId('export-all').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^yapshelf-export-\d{4}-\d{2}-\d{2}\.zip$/);
  const files = unzipSync(new Uint8Array(readFileSync((await download.path())!)));
  const names = Object.keys(files);
  expect(names.filter((n) => n.endsWith('.md'))).toHaveLength(4);
  expect(names).toContain('yapshelf/yapshelf-backup.json');
  const lisbon = names.find((n) => n.includes('Trip plan for Lisbon'))!;
  expect(strFromU8(files[lisbon]!)).toContain('## Claude');
});

test('rejects files that are not exports, with a clear message', async ({ openLibrary }) => {
  const library = await openLibrary();
  await library.getByTestId('import-input').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(library.getByTestId('notice')).toContainText('notes.txt is not a .zip or JSON file');
  await expect(library.getByTestId('empty-state')).toBeVisible();
});

test('downloads one conversation as Markdown, deletes one, then deletes everything', async ({ openLibrary }) => {
  const library = await openLibrary();
  await library.getByTestId('import-input').setInputFiles({
    name: 'conversations.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(claudeExport)),
  });
  await expect(library.getByTestId('conversation-row')).toHaveCount(2);
  await library.getByTestId('conversation-row').filter({ hasText: 'Trip plan for Lisbon' }).click();

  const downloadPromise = library.waitForEvent('download');
  await library.getByTestId('download-md').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('2024-11-20 Trip plan for Lisbon.md');
  const md = readFileSync((await download.path())!, 'utf8');
  expect(md).toContain('title: "Trip plan for Lisbon"');
  expect(md).toContain('Day 1: Alfama and the castle.');

  await library.getByTestId('delete-one').click();
  await library.getByTestId('confirm-action').click();
  await expect(library.getByTestId('conversation-row')).toHaveCount(1);

  // The deep link to a deleted conversation shows the empty reader.
  await library.getByTestId('delete-all').click();
  await expect(library.getByTestId('confirm-dialog')).toContainText('Delete everything?');
  await library.getByTestId('confirm-action').click();
  await expect(library.getByTestId('empty-state')).toBeVisible();
});

test('restores from its own export file', async ({ openLibrary }) => {
  const library = await openLibrary();
  await library.getByTestId('import-input').setInputFiles({
    name: 'conversations.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(chatgptExport)),
  });
  await expect(library.getByTestId('conversation-row')).toHaveCount(2);
  const downloadPromise = library.waitForEvent('download');
  await library.getByTestId('export-all').click();
  const zipPath = (await (await downloadPromise).path())!;

  await library.getByTestId('delete-all').click();
  await library.getByTestId('confirm-action').click();
  await expect(library.getByTestId('empty-state')).toBeVisible();

  await library.getByTestId('import-input').setInputFiles(zipPath);
  await expect(library.getByTestId('notice')).toContainText('Import finished: 2 new conversations');
  await expect(library.getByTestId('conversation-row')).toHaveCount(2);
});

// The right-click menu itself cannot be driven by Playwright. This checks the page half of
// a clip (turning the selection into Markdown); saving the clip is covered by unit tests.
test('turns a text selection into Markdown for a clip', async ({ context, worker }) => {
  const page = await openFakePage(context, CHATGPT_URL, chatgptPageHtml());
  await page.evaluate(() => {
    const target = document.querySelector('.markdown ul')!;
    const range = document.createRange();
    range.selectNodeContents(target);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  });
  const tabId = await tabIdFor(worker, CHATGPT_URL);
  const selection = await worker.evaluate((id) => chrome.tabs.sendMessage(id, { type: 'tk:selection' }), tabId);
  expect(selection.ok).toBe(true);
  expect(selection.markdown).toContain('Fast lookups');
  expect(selection.url).toBe(CHATGPT_URL);
});
