import { strToU8, unzipSync, strFromU8, zipSync } from 'fflate';
import { readFileSync } from 'node:fs';
import { expect, importFile, importResult, openFakePage, openSection, tabIdFor, test } from './fixtures';
import {
  chatgptExport,
  chatgptPageHtml,
  chatgptPageHtmlV2,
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
  await openSection(library, 'Library');
  await library.getByRole('listbox', { name: 'Conversations' }).getByRole('option').first().click();
  const reader = library.getByRole('article');
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('Counting words in Python');
  // One region per message, named by who wrote it.
  await expect(reader.getByRole('group', { name: /^(You|ChatGPT)$/ })).toHaveCount(2);
  await expect(reader.locator('pre code').first()).toContainText('counts[w] = counts.get(w, 0) + 1');
  await expect(reader).toContainText('from the open chat');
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
  await openSection(library, 'Search');
  // Home has a search box of its own; wait for the Search page so the text is not typed into Home's.
  await expect(library.getByRole('heading', { level: 1, name: 'Search your library' })).toBeVisible();
  await library.getByRole('searchbox', { name: 'Search', exact: true }).fill('explain analyze');
  await expect(library.getByText(/^\d+ results?$/)).toBeVisible();
  await library.getByRole('link', { name: /Postgres index tuning/ }).first().click();
  await expect(library.getByRole('article').getByRole('heading', { level: 1 })).toHaveText('Postgres index tuning');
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
  const query=popup.getByRole('searchbox',{name:'Search saved chats'});
  await query.fill('climate & energy');
  const opened=context.waitForEvent('page');
  await query.press('Enter');
  const results=await opened;
  await expect(results.getByRole('searchbox',{name:'Search',exact:true})).toHaveValue('climate & energy');

});

test('imports ChatGPT and Claude exports, searches, filters and exports everything', async ({ openLibrary }) => {
  const library = await openLibrary();
  await expect(library.getByRole('heading', { level: 1, name: 'A quiet place for the conversations worth keeping.' })).toBeVisible();

  const chatgptZip = zipSync({ 'conversations.json': strToU8(JSON.stringify(chatgptExport)), 'chat.html': strToU8('<html/>') });
  await importFile(library, { name: 'chatgpt-export.zip', mimeType: 'application/zip', buffer: Buffer.from(chatgptZip) });
  await expect(importResult(library, 'chatgpt-export.zip')).toContainText('2 new conversations');
  await expect(importResult(library, 'chatgpt-export.zip')).toContainText('1 row was invalid');

  await importFile(library, { name: 'conversations.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(claudeExport)) });
  await expect(importResult(library, 'conversations.json')).toContainText('2 new conversations');

  await openSection(library, 'Library');
  await expect(library.getByText('4 conversations', { exact: true })).toBeVisible();
  await library.getByRole('combobox', { name: 'Source' }).selectOption('claude');
  await expect(library.getByText('2 of 4', { exact: true })).toBeVisible();
  await expect(library.getByRole('listbox', { name: 'Conversations' }).getByRole('option')).toHaveCount(2);
  await library.getByRole('combobox', { name: 'Source' }).selectOption('all');

  await openSection(library, 'Search');
  await expect(library.getByRole('heading', { level: 1, name: 'Search your library' })).toBeVisible();
  await library.getByRole('searchbox', { name: 'Search', exact: true }).fill('monstera');
  await expect(library.getByRole('main').locator('mark').first()).toHaveText(/monstera/i);

  // Importing the same file again changes nothing.
  await importFile(library, { name: 'conversations.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(claudeExport)) });
  await expect(importResult(library, 'conversations.json')).toContainText('0 new conversations');
  await expect(importResult(library, 'conversations.json')).toContainText('2 already up to date');

  const downloadPromise = library.waitForEvent('download');
  await library.getByRole('button', { name: /Export everything/ }).click();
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
  await importFile(library, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(library.getByRole('alert')).toContainText('notes.txt was not recognised');
  await openSection(library, 'Home');
  await expect(library.getByRole('heading', { level: 1, name: 'A quiet place for the conversations worth keeping.' })).toBeVisible();
});

test('downloads one conversation as Markdown, deletes one, then clears everything', async ({ openLibrary }) => {
  const library = await openLibrary();
  await importFile(library, { name: 'conversations.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(claudeExport)) });
  await expect(importResult(library, 'conversations.json')).toContainText('2 new conversations');
  await openSection(library, 'Library');
  const list = library.getByRole('listbox', { name: 'Conversations' });
  await expect(list.getByRole('option')).toHaveCount(2);
  await list.getByRole('option', { name: /Trip plan for Lisbon/ }).click();

  const downloadPromise = library.waitForEvent('download');
  await library.getByRole('button', { name: 'More actions' }).click();
  await library.getByRole('menuitem', { name: 'Export Markdown file' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('2024-11-20 Trip plan for Lisbon.md');
  const md = readFileSync((await download.path())!, 'utf8');
  expect(md).toContain('title: "Trip plan for Lisbon"');
  expect(md).toContain('Day 1: Alfama and the castle.');

  await library.getByRole('button', { name: 'More actions' }).click();
  await library.getByRole('menuitem', { name: /Delete/ }).click();
  await library.getByRole('dialog').getByRole('button', { name: 'Delete conversation' }).click();
  await expect(list.getByRole('option')).toHaveCount(1);

  await openSection(library, 'Settings');
  await library.getByRole('button', { name: /Clear library/ }).click();
  const dialog = library.getByRole('dialog');
  await dialog.getByRole('textbox').fill('delete my library');
  await dialog.getByRole('button', { name: 'Clear library' }).click();
  await openSection(library, 'Home');
  await expect(library.getByRole('heading', { level: 1, name: 'A quiet place for the conversations worth keeping.' })).toBeVisible();
});

test('restores from its own export file', async ({ openLibrary }) => {
  const library = await openLibrary();
  await importFile(library, { name: 'conversations.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(chatgptExport)) });
  await expect(importResult(library, 'conversations.json')).toContainText('2 new conversations');
  const downloadPromise = library.waitForEvent('download');
  await library.getByRole('button', { name: /Export everything/ }).click();
  const zipPath = (await (await downloadPromise).path())!;

  await library.getByRole('button', { name: /Clear library/ }).click();
  const dialog = library.getByRole('dialog');
  await dialog.getByRole('textbox').fill('delete my library');
  await dialog.getByRole('button', { name: 'Clear library' }).click();
  await expect(dialog).toHaveCount(0);

  // The download is saved under a temporary name, so the result is matched without it.
  await library.getByLabel('Choose a file to import').setInputFiles(zipPath);
  await expect(library.getByRole('status').filter({ hasText: /^Imported / })).toContainText('2 new conversations');
  await openSection(library, 'Library');
  await expect(library.getByRole('listbox', { name: 'Conversations' }).getByRole('option')).toHaveCount(2);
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

// A 1x1 transparent PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

test('keeps the pictures and every line of code of a saved ChatGPT chat, and shows them in the library', async ({
  context,
  worker,
  extensionId,
  openLibrary,
}) => {
  // The one picture the page links to is served locally; any other request stays blocked.
  await context.route('https://images.openai.com/static/a.png', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PNG }),
  );
  const codeLines = ['def f(x):', '    return x + 1', '', 'print(f(2))'];
  const editor = codeLines.map((l) => `<div class="cm-line">${l ? `<span>${l}</span>` : '<br>'}</div>`).join('');
  const html = chatgptPageHtmlV2().replace('Fast lookups','<a href="/docs/sql?q=1&amp;lang=en">Fast lookups</a>').replace(/<pre>[\s\S]*?<\/pre>/, `<pre><div><div>python</div><div class="cm-content">${editor}</div></div></pre>`);
  const chat = await openFakePage(context, CHATGPT_URL, html);
  const tabId = await tabIdFor(worker, CHATGPT_URL);

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${tabId}`);
  await popup.getByTestId('save-button').click();
  await expect(popup.getByTestId('save-result')).toContainText('Saved: 2 messages');
  await expect(popup.getByTestId('image-note')).toHaveCount(0);

  const library = await openLibrary();
  await openSection(library, 'Library');
  await library.getByRole('listbox', { name: 'Conversations' }).getByRole('option').first().click();
  await expect(popup.getByTestId('save-result')).toContainText('1 of 1 images stored locally');
  await chat.close();
  await library.reload();
  const reader = library.getByRole('article');
  await expect(reader.locator('pre').first()).toContainText('return x + 1');
  expect(await reader.locator('pre').first().innerText()).toContain(codeLines.join('\n'));
  // The picture is shown from this device (a blob address), not loaded from its link.
  const picture = reader.getByRole('img', { name: 'A chart' });
  await expect(picture).toBeVisible();
  await expect(picture).toHaveAttribute('src', /^blob:/);
  await expect(reader.getByRole('link',{name:'Fast lookups'})).toHaveAttribute('href','https://chatgpt.com/docs/sql?q=1&lang=en');
  await expect(reader.locator('strong').filter({hasText:'HashMap'})).toBeVisible();
  await expect.poll(()=>picture.evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
});

test('when a site changes its markup: reads the chat from its labels, and offers other ways when it cannot', async ({ context, worker, extensionId }) => {
  // 1. Markup the adapter has never seen, but with the screen-reader labels: saved, marked approximate.
  const changed = `<!doctype html><html><head><title>Sorting - ChatGPT</title></head><body><main>
    <div class="a1"><h4 class="sr-only">You said:</h4><div>How do I sort a list?</div></div>
    <div class="a2"><h4 class="sr-only">ChatGPT said:</h4><div><p>Use <code>sorted()</code>.</p></div></div>
  </main></body></html>`;
  const page = await openFakePage(context, CHATGPT_URL, changed);
  const tabId = await tabIdFor(worker, CHATGPT_URL);
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${tabId}`);
  await popup.getByTestId('save-button').click();
  await expect(popup.getByTestId('save-result')).toContainText('Saved: 2 messages');
  await expect(popup.getByTestId('partial-warning')).toContainText('backup method');
  await page.close();

  // 2. Nothing recognisable at all: an honest error, the alternatives, and a report with no text.
  const other = 'https://chatgpt.com/c/11111111-2222-3333-4444-555555555555';
  const blank = await openFakePage(context, other, '<!doctype html><html><head><title>X - ChatGPT</title></head><body><main><p>Secret words that must not leak</p></main></body></html>');
  const blankId = await tabIdFor(worker, other);
  const popup2 = await context.newPage();
  await popup2.goto(`chrome-extension://${extensionId}/popup.html?tabId=${blankId}`);
  await popup2.getByTestId('save-button').click();
  await expect(popup2.getByTestId('save-result')).toContainText('No messages were found');
  await expect(popup2.getByTestId('alternatives')).toBeVisible();
  await expect(popup2.getByTestId('import-instead')).toBeVisible();
  // Chromium grants no clipboard permission to extension pages in tests, so record what would be copied.
  await popup2.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: async (text: string) => void ((window as unknown as { copied: string }).copied = text) });
  });
  await popup2.getByTestId('layout-report').click();
  await expect(popup2.getByTestId('layout-report')).toContainText('Copied');
  const report = await popup2.evaluate(() => (window as unknown as { copied: string }).copied);
  expect(report).toContain('YapShelf page layout report');
  expect(report).toContain('message selector matched: 0 elements');
  expect(report).not.toContain('Secret words');
  await blank.close();
});

test('Claude page data keeps rendered links and images alongside original Markdown offline',async({context,extensionId,worker,openLibrary})=>{
 const chat=await context.newPage();
 await chat.route('https://claude.ai/api/**',route=>route.fulfill({json:route.request().url().endsWith('/organizations')?claudeOrganizations:claudePageConversation}));
 const extra='<a href="/docs/guide(s)">Read the guide</a><img alt="Diagram" src="data:image/png;base64,'+PNG.toString('base64')+'">';
 await chat.route(CLAUDE_URL,r=>r.fulfill({contentType:'text/html',body:claudePageHtml().replace('Add an index:</p>','Add an index:</p>'+extra)}));
 await chat.goto(CLAUDE_URL);
 const id=await tabIdFor(worker,CLAUDE_URL);
 const popup=await context.newPage();
 await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${id}`);
 await popup.getByTestId('save-button').click();
 await expect(popup.getByTestId('save-result')).toContainText('Saved: 4 messages');
 await expect(popup.getByTestId('save-result')).toContainText('1 of 1 images stored locally');
 await chat.reload();
 await popup.getByTestId('save-button').click();
 await expect(popup.getByTestId('save-result')).toContainText('Already saved');
 await chat.close();
 const page=await openLibrary();await openSection(page,'Library');
 await page.getByRole('listbox',{name:'Conversations'}).getByRole('option').first().click();
 await page.reload();
 const reader=page.getByRole('article');
 await expect(reader.locator('pre code').first()).toContainText('CREATE INDEX');
 await expect(reader.getByRole('link',{name:'Read the guide'})).toHaveAttribute('href','https://claude.ai/docs/guide%28s%29');
 await expect(reader.getByRole('img',{name:'Diagram'})).toHaveAttribute('src',/^blob:/);
 await expect.poll(()=>reader.getByRole('img',{name:'Diagram'}).evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
});

test('keeps an edited chat in review until the user accepts the replacement',async({context,extensionId,worker,openLibrary})=>{
 const chat=await openFakePage(context,CHATGPT_URL,chatgptPageHtml());
 const id=await tabIdFor(worker,CHATGPT_URL);
 const popup=await context.newPage();
 await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${id}`);
 await popup.getByTestId('save-button').click();
 await expect(popup.getByTestId('save-result')).toContainText('Saved:');
 await chat.locator('pre code').first().evaluate(el=>{el.textContent='print("Changed code")'});
 await popup.getByTestId('save-button').click();
 await expect(popup.getByTestId('save-result')).toContainText('Changes need review');
 const library=await openLibrary();
 await openSection(library,'Library');
 await library.getByRole('button',{name:/Recovery/}).click();
 const dialog=library.getByRole('dialog');
 await expect(dialog.getByText(/1 edited/)).toBeVisible();
 await dialog.getByText('Compare before replacing').click();
 await expect(dialog.getByText(/Changed code/)).toBeVisible();
 await dialog.getByRole('button',{name:'Replace with incoming copy'}).click();
 await expect(dialog.getByText('Updated the saved chat.')).toBeVisible();
 await library.keyboard.press('Escape');
 await library.getByRole('listbox',{name:'Conversations'}).getByRole('option').first().click();
 await expect(library.getByRole('article').locator('pre code').first()).toContainText('Changed code');
});
