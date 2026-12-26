import { expect, importFile, importResult, openFakePage, openSection, tabIdFor, test } from './fixtures';
import { chatgptExport, chatgptPageHtml } from '@yapshelf/core/testing/data';

const CHATGPT_URL = 'https://chatgpt.com/c/6759e1a2-3b4c-8000-9d1e-0f1a2b3c4d5e';

/** A ChatGPT export with `count` small conversations, made from the shared fixture. */
function manyConversations(count: number): Buffer {
  const base = chatgptExport[0]!;
  const list = Array.from({ length: count }, (_, i) => {
    const id = `6759e1a2-3b4c-8000-9d1e-${String(i).padStart(12, '0')}`;
    return { ...base, id, conversation_id: id, title: `Saved chat ${i + 1}` };
  });
  return Buffer.from(JSON.stringify(list));
}

test('shows the YapShelf name in the manifest, popup and library', async ({ context, worker, extensionId, openLibrary }) => {
  const manifest = await worker.evaluate(() => chrome.runtime.getManifest());
  expect(manifest.name).toMatch(/^YapShelf/);
  expect(manifest.short_name).toBe('YapShelf');
  expect(manifest.action?.default_title).toBe('YapShelf');

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(popup).toHaveTitle('YapShelf');
  await expect(popup.getByText('Threadkeep')).toHaveCount(0);

  const library = await openLibrary();
  await expect(library).toHaveTitle('YapShelf library');
  await expect(library.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'YapShelf' })).toBeVisible();
  await expect(library.getByText('Threadkeep')).toHaveCount(0);
});

test('creates a project from the popup and adds the chat to it', async ({ context, worker, extensionId, openLibrary }) => {
  const chat = await openFakePage(context, CHATGPT_URL, chatgptPageHtml());
  const tabId = await tabIdFor(worker, CHATGPT_URL);
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${tabId}`);

  await expect(popup.getByTestId('not-saved-hint')).toBeVisible();
  await popup.getByTestId('save-button').click();
  await expect(popup.getByTestId('save-result')).toContainText('Saved: 2 messages');

  await popup.getByTestId('new-project-input').fill('Python tips');
  await popup.getByTestId('new-project-add').click();
  const chip = popup.getByTestId('project-chip').filter({ hasText: 'Python tips' });
  await expect(chip).toHaveAttribute('aria-pressed', 'true');

  // Toggling the chip removes the chat from the project and adds it back.
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'false');
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');

  const library = await openLibrary();
  await openSection(library, 'Projects');
  await expect(library.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();
  await library.getByRole('main').getByRole('link', { name: /Python tips/ }).click();
  await expect(library.getByRole('heading', { level: 1 })).toHaveText('Python tips');
  await library.getByRole('tab', { name: /^Conversations/ }).click();
  const panel = library.getByRole('tabpanel');
  await expect(panel.getByRole('link', { name: /Counting words in Python/ })).toHaveCount(1);
  await chat.close();
});

// Some sites want the keyboard back after any key or click outside their message box.
for (const [name, habit] of [
  ['moves every key to its message box', "addEventListener('keydown', (e) => { if (e.target !== box) box.focus(); }, true)"],
  [
    'writes every key into its message box',
    "document.addEventListener('keydown', (e) => { if (e.target !== box && e.key.length === 1) { e.preventDefault(); box.textContent += e.key; } }, true)",
  ],
  [
    'returns to its message box on clicks outside the chat',
    "document.addEventListener('click', (e) => { if (!e.target.closest('main')) box.focus(); })",
  ],
  ['keeps Escape for its own menus', "document.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.stopPropagation(); }, true)"],
] as const) {
  test(`keeps the comment of a highlight on a site that ${name}`, async ({ context, openLibrary }) => {
    const html = chatgptPageHtml().replace(
      '</main>',
      `</main><div id="box" contenteditable="true" role="textbox"></div><script>const box = document.getElementById('box'); ${habit};</script>`,
    );
    const page = await openFakePage(context, CHATGPT_URL, html);
    const cdp = await context.newCDPSession(page);
    const find = async (label: string) =>
      (await cdp.send('Accessibility.getFullAXTree')).nodes.find((n) => n.name?.value === label && n.role?.value !== 'StaticText');
    const click = async (label: string) => {
      await expect.poll(() => find(label)).toBeTruthy();
      const { model } = await cdp.send('DOM.getBoxModel', { backendNodeId: (await find(label))!.backendDOMNodeId });
      await page.mouse.click(model.content[0]! + 8, model.content[1]! + 8);
    };
    const passage = page.locator('.markdown li').first();

    await passage.click({ clickCount: 3 });
    await click('Save this passage to YapShelf');
    await expect.poll(() => find('Save highlight to YapShelf')).toBeTruthy();
    await page.keyboard.press('Escape');
    await expect.poll(() => find('Save highlight to YapShelf')).toBeFalsy();

    await passage.click({ clickCount: 3 });
    await click('Save this passage to YapShelf');
    await click('Idea');
    await click('Comment (optional)');
    await page.keyboard.type('Use this at work');
    await click('Save');
    await expect.poll(() => find('Save highlight to YapShelf'), { timeout: 10_000 }).toBeFalsy();
    await expect(page.locator('#box')).toHaveText('');

    const library = await openLibrary();
    await openSection(library, 'Library');
    await library.getByRole('listbox', { name: 'Conversations' }).getByRole('option').first().click();
    const panelToggle = library.getByRole('button', { name: /conversation panel/ });
    if ((await panelToggle.getAttribute('aria-pressed')) !== 'true') await panelToggle.click();
    const aside = library.getByRole('complementary', { name: 'Conversation panel' });
    await aside.getByRole('tab', { name: /Highlights/ }).click();
    await expect(aside.getByRole('listitem')).toContainText('Idea');
    await aside.getByRole('listitem').getByRole('link').click();
    await expect(library.getByText('Use this at work')).toBeVisible();
  });
}

// Playwright cannot open the browser's own right-click menu. This drives both halves of the
// menu path separately: the page half (finding the selected passage, as the menu asks the
// content script) and saving through the same panel the keyboard command opens.
test('saves a selected passage as a decision and jumps back to it in the library', async ({
  context,
  worker,
  openLibrary,
}) => {
  const page = await openFakePage(context, CHATGPT_URL, chatgptPageHtml());
  await page.evaluate(() => {
    const target = document.querySelector('.markdown ul')!;
    const range = document.createRange();
    range.selectNodeContents(target);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  });
  const tabId = await tabIdFor(worker, CHATGPT_URL);

  const target = await worker.evaluate(
    (id) => chrome.tabs.sendMessage(id, { type: 'ys:target', mode: 'selection' }),
    tabId,
  );
  expect(target.ok).toBe(true);
  expect(target.target.role).toBe('assistant');
  expect(target.target.quote).toContain('Fast lookups');

  await page.bringToFront();
  const opened = await worker.evaluate((id) => chrome.tabs.sendMessage(id, { type: 'ys:show-highlighter' }), tabId);
  expect(opened).toBe(true);
  // The panel opens on Note; the arrow key moves to Decision. Then type a comment and save.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Use a dict for counting');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');

  const library = await openLibrary();
  await openSection(library, 'Library');
  await library.getByRole('listbox', { name: 'Conversations' }).getByRole('option').first().click();
  // Narrow windows keep the side panel closed until it is asked for.
  const panelToggle = library.getByRole('button', { name: /conversation panel/ });
  if ((await panelToggle.getAttribute('aria-pressed')) !== 'true') await panelToggle.click();
  const aside = library.getByRole('complementary', { name: 'Conversation panel' });
  await expect(aside.getByRole('tab', { name: /Contents/ })).toHaveAttribute('aria-selected', 'true');
  const main = await library.locator('.ys-reader__main').boundingBox();
  const panel = await aside.boundingBox();
  const bar = await library.locator('.ys-reader__bar').boundingBox();
  expect(panel!.x).toBeGreaterThan(main!.x + main!.width);
  expect(panel!.y).toBeGreaterThan(bar!.y + bar!.height);
  await aside.getByRole('tab', { name: /Highlights/ }).click();
  await expect(aside.getByRole('listitem')).toHaveCount(1);
  await expect(aside.getByRole('listitem')).toContainText('Decision');
  await aside.getByRole('listitem').getByRole('link').click();
  await expect(library.getByText('Use a dict for counting')).toBeVisible();
  const jump = library.getByRole('link', { name: 'Jump to message' });
  const jumpUrl = new URL((await jump.getAttribute('href'))!, 'https://x.invalid/');
  const conversationId = jumpUrl.hash.match(/^#\/conversations\/([^?]+)/)![1]!;
  const messageId = new URLSearchParams(jumpUrl.hash.split('?')[1]).get('m')!;

  // Links saved before the shared workspace use the old address and still land on the message.
  await library.goto(library.url().replace(/#.*$/, `#/c/${conversationId}/m/${messageId}`));
  await expect(library).toHaveURL(new RegExp(`#/conversations/${conversationId}\\?m=${messageId}$`));
  const focused = library.locator(':focus');
  await expect(focused).toHaveRole('group');
  await expect(focused).toContainText('Fast lookups');
});

test('reminds about backups once the library is big and no backup was made', async ({
  context,
  extensionId,
  worker,
  openLibrary,
}) => {
  const library = await openLibrary();
  await importFile(library, { name: 'conversations.json', mimeType: 'application/json', buffer: manyConversations(20) });
  await expect(importResult(library, 'conversations.json')).toContainText('20 new conversations');

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(popup.getByTestId('backup-reminder')).toContainText('no backup yet');

  // A backup made 3 days ago hides the reminder; one from 30 days ago shows it again.
  const day = 24 * 60 * 60 * 1000;
  await worker.evaluate((at) => chrome.storage.local.set({ 'ys.lastBackupAt': at }), Date.now() - 3 * day);
  await popup.reload();
  await expect(popup.getByTestId('saved-count')).toHaveText('20 chats saved');
  await expect(popup.getByTestId('backup-reminder')).toHaveCount(0);
  await worker.evaluate((at) => chrome.storage.local.set({ 'ys.lastBackupAt': at }), Date.now() - 30 * day);
  await popup.reload();
  await expect(popup.getByTestId('backup-reminder')).toContainText('30 days ago');
});

test('a backup from the library hides the popup reminder', async ({ context, extensionId, openLibrary }) => {
  const library = await openLibrary();
  await importFile(library, { name: 'conversations.json', mimeType: 'application/json', buffer: manyConversations(20) });
  await expect(importResult(library, 'conversations.json')).toContainText('20 new conversations');
  const downloadPromise = library.waitForEvent('download');
  await library.getByRole('button', { name: 'Export backup (.json)' }).click();
  await downloadPromise;

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(popup.getByTestId('saved-count')).toHaveText('20 chats saved');
  await expect(popup.getByTestId('backup-reminder')).toHaveCount(0);
});

test('shows backup and local folder sync settings', async ({ openLibrary }) => {
  const library = await openLibrary();
  await openSection(library, 'Settings');
  await expect(library).toHaveURL(/#\/settings$/);
  await expect(library.getByRole('region', { name: 'Backup and import' })).toBeVisible();
  const sync = library.getByRole('region', { name: 'Backup folder' });
  await expect(sync).toContainText('yapshelf-library.json');
  await expect(sync).toContainText('yapshelf-inbox.json');
  await expect(sync.getByRole('button', { name: 'Choose a folder' })).toBeVisible();
  await expect(sync).toContainText('Not connected');
});

test('opens the old settings address in the workspace', async ({ extensionId, context }) => {
  const library = await context.newPage();
  const errors: string[] = [];
  library.on('pageerror', (error) => errors.push(error.message));
  library.on('console', (message) => {
    if (message.type() === 'error' || /on-device AI is disabled|flag gating model execution/i.test(message.text())) {
      errors.push(message.text());
    }
  });
  await library.goto(`chrome-extension://${extensionId}/library.html#/settings`);
  await expect(library.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(library.getByText(/Turn this on to check for an installed model/)).toBeVisible();
  expect(errors).toEqual([]);
});
