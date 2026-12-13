import { expect, openFakePage, tabIdFor, test } from './fixtures';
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
  await expect(library.locator('.logo')).toHaveText('YapShelf');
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
  await library.getByTestId('project-filter').filter({ hasText: 'Python tips' }).click();
  await expect(library.getByTestId('project-title')).toHaveText('Python tips');
  await expect(library.getByTestId('conversation-row')).toHaveCount(1);
  await expect(library.getByTestId('conversation-row')).toContainText('Counting words in Python');
  await chat.close();
});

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
  await library.getByTestId('conversation-row').first().click();
  const highlight = library.getByTestId('highlight');
  await expect(highlight).toHaveCount(1);
  await expect(highlight.getByTestId('highlight-type')).toHaveText('Decision');
  await expect(highlight).toContainText('Use a dict for counting');
  await highlight.getByTestId('jump-to-message').click();
  await expect(library).toHaveURL(/#\/c\/[^/]+\/m\/.+/);
  await expect(library.locator('[data-testid="message"]:focus')).toHaveCount(1);
});

test('reminds about backups once the library is big and no backup was made', async ({
  context,
  extensionId,
  worker,
  openLibrary,
}) => {
  const library = await openLibrary();
  await library.getByTestId('import-input').setInputFiles({
    name: 'conversations.json',
    mimeType: 'application/json',
    buffer: manyConversations(20),
  });
  await expect(library.getByTestId('notice')).toContainText('20 new conversations');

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

test('shows backup and local folder sync settings', async ({ openLibrary }) => {
  const library = await openLibrary();
  await library.getByTestId('open-settings').click();
  await expect(library).toHaveURL(/#\/settings$/);
  await expect(library.getByTestId('backup-section')).toBeVisible();
  const sync = library.getByTestId('folder-sync');
  await expect(sync).toContainText('yapshelf-library.json');
  await expect(sync).toContainText('yapshelf-inbox.json');
  await expect(sync.getByTestId('folder-choose')).toBeVisible();
  await expect(sync.getByTestId('folder-status')).toContainText('Not connected to a folder.');
});
