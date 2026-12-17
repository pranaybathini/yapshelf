import { test, expect } from './fixtures';
test('slash opens a private prompt picker and inserts without submitting', async ({ openLibrary, context }) => {
  const page = await openLibrary();
  await page.getByRole('link', { name: 'Go to Prompts' }).click();
  await page.getByRole('button', { name: 'Write a prompt' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Summarize');
  await page.getByLabel('Prompt', { exact: true }).fill('Summarize {{topic}}');
  await page.getByRole('button', { name: 'Save prompt' }).click();
  await page.getByRole('button', { name: 'Copy prompt' }).waitFor();
  for (const [url, html] of [
    ['https://chatgpt.com/', '<textarea id="prompt-textarea"></textarea>'],
    ['https://claude.ai/new', '<div class="ProseMirror" contenteditable="true"></div>'],
  ] as const) {
    const chat = await context.newPage();
    await chat.route(url, (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await chat.goto(url);
    const editor = chat.locator('textarea,.ProseMirror');
    await editor.click();
    await chat.keyboard.type('draft/');
    await expect(editor).toBeFocused();
    await editor.fill('');
    await editor.evaluate((el) => el.dispatchEvent(new InputEvent('input', { data: '/', bubbles: true })));
    await expect(editor).toBeFocused();
    await chat.keyboard.type('/');
    await expect
      .poll(() =>
        chat.evaluate(
          () => document.activeElement?.shadowRoot === null && document.activeElement?.parentElement === document.documentElement,
        ),
      )
      .toBe(true);
    const cdp = await context.newCDPSession(chat);
    await expect
      .poll(async () => (await cdp.send('Accessibility.getFullAXTree')).nodes.map((n) => n.name?.value))
      .toContain('Summarize');
    await chat.keyboard.type('summ');
    await chat.keyboard.press('Enter');
    await chat.keyboard.type('this draft');
    await chat.keyboard.press('Tab');
    await chat.keyboard.press('Enter');
    await expect
      .poll(() => editor.evaluate((e) => (e instanceof HTMLTextAreaElement ? e.value : e.textContent)))
      .toBe('Summarize this draft');
    await chat.close();
  }
  await expect(page.getByText(/Used 2×/)).toBeVisible();
});

test('meaning search uses the bundled offline worker and opens a related result', async ({ openLibrary }) => {
  const page = await openLibrary();
  await page.getByLabel('Choose a file to import').setInputFiles({
    name: 'chats.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify([
        {
          uuid: 'abcde111-1111-4111-b111-111111111111',
          name: 'Paris vacation',
          created_at: '2025-01-08T00:12:00Z',
          chat_messages: [
            { uuid: 'm1', text: 'Find a hotel and train tickets', sender: 'human' },
            { uuid: 'm2', text: 'Start in Paris', sender: 'assistant' },
          ],
        },
      ]),
    ),
  });
  await page.getByRole('heading', { name: 'Your library', exact: true }).waitFor();
  await page.getByRole('link', { name: 'Go to Search' }).click();
  await page.getByRole('button', { name: 'Search by meaning' }).click();
  await page.getByLabel('Search', { exact: true }).fill('holiday');
  await page.locator('.ys-results a').first().click({ timeout: 8000 });
  await expect(page.getByRole('heading', { name: 'Paris vacation', level: 1 })).toBeVisible();
});
