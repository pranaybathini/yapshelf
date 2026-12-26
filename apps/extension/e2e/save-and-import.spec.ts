import { chatgptPageHtml, CHATGPT_ID_1 } from '@yapshelf/core/testing/data';
import { expect, importFile, importResult, openFakePage, openSection, tabIdFor, test } from './fixtures';

const URL = `https://chatgpt.com/c/${CHATGPT_ID_1}`;
const NAME = 'conversations.json';

/** The chat of `chatgptPageHtml`, written the way ChatGPT writes it in an export. */
function sameChatInAnExport() {
  const messages = [
    { id: 'aaa-1', role: 'user', text: 'How do I count words?\nKeep it short.' },
    {
      id: 'bbb-2',
      role: 'assistant',
      text: 'Use a __HashMap__:\n```python\ncounts = {}\nfor w in words:\n    counts[w] = counts.get(w, 0) + 1\n```\n* Fast lookups\n* Simple\n\n|Op|Cost|\n|---|---|\n|get|O(1)|',
    },
  ];
  const mapping: Record<string, unknown> = { root: { id: 'root', message: null, parent: null, children: ['n0'] } };
  messages.forEach((m, i) => {
    mapping[`n${i}`] = {
      id: `n${i}`,
      parent: i ? `n${i - 1}` : 'root',
      children: i + 1 < messages.length ? [`n${i + 1}`] : [],
      message: { id: m.id, author: { role: m.role }, create_time: 1733900000 + i, content: { content_type: 'text', parts: [m.text] }, metadata: {} },
    };
  });
  const chat = { title: 'Counting words in Python', create_time: 1733900000, update_time: 1733900009, conversation_id: CHATGPT_ID_1, id: CHATGPT_ID_1, current_node: 'n1', mapping };
  return { name: NAME, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([chat])) };
}

test('a chat saved from its page and found again in an export stays one chat, with nothing to review', async ({ context, worker, extensionId, openLibrary }) => {
  await openFakePage(context, URL, chatgptPageHtml());
  const tabId = await tabIdFor(worker, URL);
  const save = async (result: RegExp) => {
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${tabId}`);
    await popup.getByTestId('save-button').or(popup.getByRole('button', { name: 'Save again' })).first().click();
    await expect(popup.getByTestId('save-result')).toContainText(result);
    await popup.close();
  };
  await save(/Saved: 2 messages/);

  const library = await openLibrary();
  await importFile(library, sameChatInAnExport());
  await expect(importResult(library, NAME)).toContainText('0 new conversations');
  await expect(importResult(library, NAME)).not.toContainText('Recovery');
  await library.reload();
  await importFile(library, sameChatInAnExport());
  await expect(importResult(library, NAME)).toContainText('1 already up to date');
  await save(/Already saved/);

  await openSection(library, 'Library');
  await expect(library.getByRole('listbox', { name: 'Conversations' }).getByRole('option')).toHaveCount(1);
});
