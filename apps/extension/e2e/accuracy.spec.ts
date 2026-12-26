import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { expect, openFakePage, openSection, tabIdFor, test } from './fixtures';

const url = 'https://chatgpt.com/c/accuracy-12345';
const table = `<table><thead><tr><th><div><p>Name</p></div></th><th>Value</th></tr></thead>
<tbody><tr><td><p><strong>Alpha</strong></p><p>Beta</p></td><td><div><code>a|b</code><br>42</div></td></tr></tbody></table>`;
function turn(n: number, body = 'Message ' + n) {
  return `<article data-testid="conversation-turn-${n}"><div data-message-author-role="${n % 2 ? 'user' : 'assistant'}" data-message-id="m${n}"><div class="markdown">${body}</div></div></article>`;
}

for (const count of [2, 120, 180]) {
  test(`preserves nested tables and all ${count} messages through storage, reader and exports`, async ({ context, worker, extensionId, openLibrary }) => {
    test.setTimeout(50000);
    const virtual = count > 2;
    const page = await openFakePage(context, url, '<!doctype html><title>Accuracy - ChatGPT</title>' +
      (virtual ? '<main style="height:400px;overflow:auto;overflow-anchor:none"><section style="height:6000px"></section></main>' : turn(1) + turn(2, table)));
    if (virtual) {
      await page.evaluate((rows) => {
        const main = document.querySelector('main')!;
        const section = document.querySelector('section')!;
        section.style.height = rows.length * 50 + 'px';
        const render = () => {
          const start = Math.min(rows.length - 12, Math.floor(main.scrollTop / 50));
          section.style.boxSizing = 'border-box';
          section.style.paddingTop = start * 50 + 'px';
          section.innerHTML = rows.slice(start, start + 12).join('');
        };
        main.scrollTop = rows.length * 50 - 400;
        main.onscroll = render;
        render();
      }, Array.from({ length: count }, (_, i) => {
        const body = i === count - 1 ? table : 'Message ' + (i + 1);
        if (count === 120) return turn(i + 1, body);
        // The newer layout supplies stable message IDs but no numbered turns.
        return i % 2
          ? `<div data-chatgpt-assistant-response><div data-response-body="m${i + 1}">${body}</div></div>`
          : `<div data-accepted-prompt-id="m${i + 1}"><div data-user-message-bubble>${body}</div></div>`;
      }));
    }
    await expect(page.locator('table')).toHaveCount(1);
    const id = await tabIdFor(worker, url);
    const generated = await worker.evaluate(tab => chrome.tabs.sendMessage(tab, { type: 'tk:capture' }), id);
    expect(generated.complete).toBe(true);
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${id}`);
    await popup.getByTestId('save-button').click();
    await expect(popup.getByTestId('save-result')).toContainText('Saved:', { timeout: 20000 });
    const library = await openLibrary();
    await openSection(library, 'Library');
    await library.getByRole('listbox', { name: 'Conversations' }).getByRole('option').first().click();
    const stored = await library.evaluate(() => new Promise<{id: string; content: string}[]>((resolve) => {
      const db = indexedDB.open('threadkeep');
      db.onsuccess = () => {
        const all = db.result.transaction('conversations').objectStore('conversations').getAll();
        all.onsuccess = () => { resolve(all.result[0].messages); db.result.close(); };
      };
    }));
    expect(stored).toEqual(generated.conversation.messages);
    expect(stored).toHaveLength(count);
    expect(stored.slice(0, -1).map(m => m.content)).toEqual(Array.from({length: count - 1}, (_, i) => 'Message ' + (i + 1)));
    expect(stored.map(m => m.id)).toEqual(Array.from({ length: count }, (_, i) => 'm' + (i + 1)));
    expect(stored.at(-1)!.content).toContain('| Name | Value |\n| --- | --- |');
    await expect(popup.getByTestId('partial-warning')).toHaveCount(0);
    const reader = library.getByRole('article');
    if (count > 150) await reader.getByRole('button', { name: /Show 30 more/ }).click();
    await expect(reader.locator('th')).toHaveText(['Name', 'Value']);
    await expect(reader.locator('td')).toHaveText(['Alpha Beta', 'a|b 42']);
    await openSection(library, 'Settings');
    const download = library.waitForEvent('download');
    await library.getByRole('button', { name: /Export everything/ }).click();
    const files = unzipSync(readFileSync(await (await download).path()));
    expect(JSON.parse(strFromU8(files['yapshelf/yapshelf-backup.json']!)).conversations[0].messages).toEqual(stored);
    const markdown = strFromU8(files[Object.keys(files).find(k => k.endsWith('.md'))!]!);
    expect(markdown.split(/^## (?:You|ChatGPT)\n\n/m).slice(1).map(s => s.trim())).toEqual(stored.map(m => m.content));
  });
}

test('a missing middle or final turn is reported as partial', async ({ context, worker }) => {
  const chat = await openFakePage(context, url, '<!doctype html><main>' + turn(1) + turn(4) + '</main>');
  const id = await tabIdFor(worker, url);
  const capture = () => worker.evaluate(tab => chrome.tabs.sendMessage(tab, { type: 'tk:capture' }), id);
  expect(await capture()).toMatchObject({ ok: true, complete: false, warnings: [expect.stringMatching(/2 parts/)] });
  await chat.locator('main').evaluate((el, html) => { el.innerHTML = html; }, turn(1) + turn(2) + turn(3));
  expect(await capture()).toMatchObject({ ok: true, complete: false, warnings: [expect.stringMatching(/could not verify/)] });
});

test('waits for a delayed final exchange even after a complete-looking reply', async ({ context, worker }) => {
  const chat = await openFakePage(context, url, '<!doctype html><main style="height:100px;overflow:auto"><div style="height:400px">' +
    turn(1) + turn(2) + '</div></main>');
  await chat.evaluate(html => {
    const main = document.querySelector('main')!;
    main.addEventListener('scroll', () => setTimeout(() => {
      main.firstElementChild!.insertAdjacentHTML('beforeend', html);
    }, 900), { once: true });
  }, turn(3) + turn(4));
  const id = await tabIdFor(worker, url);
  const result = await worker.evaluate(tab => chrome.tabs.sendMessage(tab, { type: 'tk:capture' }), id);
  expect(result.complete).toBe(true);
  expect(result.conversation.messages.map((m: {id: string}) => m.id)).toEqual(['m1', 'm2', 'm3', 'm4']);
  await expect.poll(() => chat.locator('main').evaluate(el => el.scrollTop)).toBe(0);
});
