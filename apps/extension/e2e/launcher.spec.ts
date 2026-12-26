import { test, expect } from './fixtures';
test('slash opens a private prompt picker and inserts without submitting', async ({ openLibrary, context }) => {
  const page = await openLibrary();
  await page.getByRole('link', { name: 'Go to Prompts' }).click();
  await page.getByRole('button', { name: 'Write a prompt' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Summarize');
  await page.getByLabel('Prompt', { exact: true }).fill('Summarize {{topic}}');
  await page.getByRole('button', { name: 'Save prompt' }).click();
  await page.getByRole('button', { name: 'Copy prompt' }).waitFor();
  let used = 0;
  for (const [url, html] of [
    ['https://chatgpt.com/', '<textarea id="prompt-textarea"></textarea>'],
    ['https://claude.ai/new', '<div class="ProseMirror" contenteditable="true"></div>'],
    // Keeps its own copy of the text and writes it back on blur, like a React-controlled box.
    [
      'https://chatgpt.com/',
      `<textarea id="mobile-composer-prompt" name="prompt"></textarea><script>
        const box = document.querySelector('textarea'); let text = '';
        box.addEventListener('input', () => { text = box.value; });
        box.addEventListener('blur', () => { box.value = text; });
      </script>`,
    ],
    ['https://gemini.google.com/app', '<div class="ql-editor ql-blank textarea" contenteditable="true" role="textbox"><p><br></p></div>'],
    // Cancels the key and writes the text itself, so no input event follows. Replaces a selection
    // only once it has heard about it.
    [
      'https://www.perplexity.ai/',
      `<div contenteditable="true" role="textbox"><p><br></p></div><script>
        const box = document.querySelector('div'); let selected = '';
        document.addEventListener('selectionchange', () => { selected = getSelection().toString(); });
        box.addEventListener('beforeinput', (e) => {
          if (e.data === '/') {
            e.preventDefault(); box.firstChild.textContent += '/'; getSelection().selectAllChildren(box.firstChild); getSelection().collapseToEnd();
          } else if (e.data?.length > 1) {
            e.preventDefault(); if (selected.trim() === '/') box.firstChild.textContent = e.data;
          }
        });
      </script>`,
    ],
    // Puts invisible characters behind the slash for a menu of its own.
    [
      'https://copilot.com/home',
      `<div contenteditable="true" role="textbox"><p><br></p></div><script>
        const box = document.querySelector('div');
        box.addEventListener('beforeinput', (e) => {
          if (e.data !== '/') return;
          e.preventDefault(); box.firstChild.textContent += '/\\u200b\\u200c'; getSelection().selectAllChildren(box.firstChild); getSelection().collapseToEnd();
        });
      </script>`,
    ],
  ] as const) {
    const chat = await context.newPage();
    await chat.route(url, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
    await chat.goto(url);
    const editor = chat.locator('textarea,[contenteditable="true"]');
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
    // The use is counted just after the text appears, so the page has to stay open until then.
    await expect(page.getByText(`Used ${++used}×`)).toBeVisible();
    await chat.close();
  }
  expect(used).toBe(6);
});

test('the prompt picker keeps the keyboard on sites that want it back', async ({ openLibrary, context }) => {
  const page = await openLibrary();
  await page.getByRole('link', { name: 'Go to Prompts' }).click();
  await page.getByRole('button', { name: 'Write a prompt' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Summarize');
  await page.getByLabel('Prompt', { exact: true }).fill('Summarize {{topic}}');
  await page.getByRole('button', { name: 'Save prompt' }).click();
  await page.getByRole('button', { name: 'Copy prompt' }).waitFor();
  for (const [url, habit] of [
    // Any key pressed outside the message box moves to the message box.
    ['https://chatgpt.com/', "addEventListener('keydown', (e) => { if (e.target !== box) box.focus(); }, true)"],
    // A key or paste outside the message box is written into it by the site itself.
    [
      'https://chatgpt.com/',
      `document.addEventListener('keydown', (e) => { if (e.target !== box && e.key.length === 1) { e.preventDefault(); box.textContent += e.key; } }, true);
       document.addEventListener('paste', (e) => { if (e.target !== box) { e.preventDefault(); box.textContent += 'pasted'; } }, true)`,
    ],
    // Any click brings the message box back.
    ['https://gemini.google.com/app', "document.addEventListener('click', () => box.focus())"],
    // Escape is kept for the site's own menus.
    ['https://claude.ai/new', "document.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.stopPropagation(); }, true)"],
  ] as const) {
    const chat = await context.newPage();
    await chat.route(url, (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: `<div class="ProseMirror" contenteditable="true" role="textbox"></div><script>const box = document.querySelector('div'); ${habit};</script>`,
      }),
    );
    await chat.goto(url);
    const editor = chat.locator('[contenteditable="true"]');
    const cdp = await context.newCDPSession(chat);
    const control = async (name: string) =>
      (await cdp.send('Accessibility.getFullAXTree')).nodes.find((n) => n.role?.value === 'button' && n.name?.value === name);
    await editor.click();
    await chat.keyboard.type('/');
    await expect.poll(() => control('Summarize')).toBeTruthy();
    const { model } = await cdp.send('DOM.getBoxModel', { backendNodeId: (await control('Summarize'))!.backendDOMNodeId });
    await chat.mouse.click(model.content[0]! + 20, model.content[1]! + 8);
    await expect.poll(() => control('Insert into chat')).toBeTruthy();
    await chat.keyboard.type('this draft');
    await chat.keyboard.press('ControlOrMeta+A');
    await chat.keyboard.press('ControlOrMeta+X');
    await chat.keyboard.press('ControlOrMeta+V');
    await chat.keyboard.press('Tab');
    await chat.keyboard.press('Enter');
    await expect(editor).toHaveText('Summarize this draft');
    await expect(editor).toBeFocused();
    // The picker checks the result for a moment before it leaves the page.
    await expect(chat.locator('html > div')).toHaveCount(0);

    await editor.fill('');
    await chat.keyboard.type('/');
    await expect.poll(() => control('Summarize')).toBeTruthy();
    await chat.keyboard.press('Escape');
    await expect.poll(() => control('Summarize')).toBeFalsy();
    await expect(editor).toBeFocused();
    await expect(editor).toHaveText('/');
    await chat.close();
  }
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
