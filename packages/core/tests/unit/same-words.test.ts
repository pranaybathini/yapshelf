import { describe, expect, it } from 'vitest';
import { Repository, YapShelfDB } from '../../src/db';
import { mergeBackup } from '../../src/restore';
import { receive } from '../../src/recovery';
import { sameWords } from '../../src/same-words';
import type { Conversation } from '../../src/schema';

/** What an export says, and what saving the same answer from the page gives. */
const PAIRS: [string, string, string][] = [
  ['bullets', 'Try:\n\n* One\n* Two\n  * Nested **bold**\n* Three', 'Try:\n\n-   One\n-   Two\n    -   Nested **bold**\n-   Three'],
  ['numbers', '1. **Dig**\n\n   Make a hole.\n\n2) Water', '1.  **Dig**\n    \n    Make a hole.\n    \n2.  Water'],
  ['a table', '| Op | Cost |\n|---|:-:|\n| get | O(1) |', '| Op | Cost |\n| --- | --- |\n| get | O(1) |'],
  ['rules and headings', '## Plan\nText\n\n---\n\n### Next\nMore\n***\nEnd', '## Plan\n\nText\n\n* * *\n\n### Next\n\nMore\n\n* * *\n\nEnd'],
  ['emphasis', 'Use _this_, __that__ and ***both***, ~~old~~.', 'Use *this*, **that** and ***both***, ~old~.'],
  ['escaped signs', 'snake_case costs 5 * 3 = 15, see [1].', 'snake\\_case costs 5 \\* 3 = 15, see \\[1\\].'],
  ['bare links', 'See https://example.com/x_y and <https://e.com>.', 'See [https://example.com/x\\_y](https://example.com/x_y) and [https://e.com](https://e.com/).'],
  ['quotes and line breaks', '> Quoted\n> second line\n\none  \ntwo\\\nthree', '> Quoted second line\n\none  \ntwo  \nthree'],
  ['a table without outer lines', 'Op | Cost\n---|---\nget | `a \\| b`', '| Op | Cost |\n| --- | --- |\n| get | `a \\| b` |'],
  ['a list with code that has lines in it', 'Use:\n* `a || b`\n* c', 'Use:\n\n-   `a || b`\n-   c'],
  ['a formula on one line', 'So:\n\\[ x^2 \\]\nDone', 'So:\n\n$$\nx^2\n$$\n\nDone'],
  ['tasks', '- [ ] todo\n- [x] done', '-   [ ]  todo\n-   [x]  done'],
  ['formulas', 'So \\(x^2\\), \\( y \\) and\n\n\\[\ny = \\frac{a}{b}\n\\]', 'So $x^2$, $y$ and\n\n$$\ny = \\frac{a}{b}\n$$'],
  ['a code block', 'Run:\n```bash\nnpm i\n\n  npm test\n```\nDone', 'Run:\n\n```bash\nnpm i\n\n  npm test\n```\n\nDone'],
  ['code inside a step', '1. Run\n\n   ```bash\n   if x\n     y\n   ```\n2. Wait', '1.  Run\n    \n    ```bash\n    if x\n      y\n    ```\n    \n2.  Wait'],
];

describe('the same words in different Markdown', () => {
  it.each(PAIRS)('%s', (_name, a, b) => {
    expect(sameWords(a, b)).toBe(true);
    expect(sameWords(b, a)).toBe(true);
  });

  it.each([
    ['a word', 'Water the roses', 'Water the tulips'],
    ['a number', '* 5 litres', '- 6 litres'],
    ['a sign between numbers', '2*3', '23'],
    ['a sign with spaces', '5 * 3', '5 3'],
    ['a price', 'It costs $5', 'It costs 5'],
    ['the end', 'One two', 'One two three'],
    ['the numbers of a list', '1. Dig', '2. Dig'],
    ['a ticked task', '- [ ] dig', '- [x] dig'],
    ['where a link goes', '[here](https://a.example)', '[here](https://b.example)'],
    ['a picture', '![rose](https://a.example/1.png)', '![rose](https://a.example/2.png)'],
    ['spaces inside code', '```\nif x:\n  y\n```', '```\nif x:\n    y\n```'],
    ['a star inside code', '```\n*p = 1\n```', '```\np = 1\n```'],
    ['a table that was saved broken', '| \nName\n\n |\n| --- |\n| \nAlpha\n\n |', '| Name |\n| --- |\n| Alpha |'],
    ['a list that was saved as text', 'One\n\nTwo', '* One\n* Two'],
    ['a heading', '## Plan\n\nDig', 'Plan\n\nDig'],
    ['paragraphs', 'One two', 'One\n\ntwo'],
    ['a quote', '> One', 'One'],
    ['cells of a table', '| a | b |\n|---|---|\n| 1 | 2 |', '| a | b |\n|---|---|\n| 1 2 | |'],
  ])('a change to %s is a change', (_name, a, b) => expect(sameWords(a, b)).toBe(false));

  it('stays quick on text made to be slow', () => {
    const start = performance.now();
    for (const part of ['[', '*', '\\[', '![', '_a', '| ', '\\(', '[a](', '> ', '- ', '$$', '`', '<http://', ' ', '\\ ', '\t|'])
      sameWords(`a${part.repeat(100_000)}b`, 'x');
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe('a chat saved from the page and then found in an export', () => {
  const fresh = () => new Repository(new YapShelfDB(crypto.randomUUID()));
  const page: Conversation = {
    schemaVersion: 1,
    id: 'chatgpt:garden',
    provider: 'chatgpt',
    kind: 'conversation',
    sourceId: 'garden',
    title: 'Garden',
    url: 'https://chatgpt.com/c/garden',
    savedAt: 5,
    capturedVia: 'page-dom',
    messages: [
      { id: 'q1', role: 'user', content: 'What first?' },
      { id: 'a1', role: 'assistant', content: PAIRS[0]![2] },
    ],
  };
  const inExport = (answer = PAIRS[0]![1]): Conversation => ({
    ...page,
    capturedVia: 'export',
    updatedAt: 100,
    messages: [
      { ...page.messages[0]!, createdAt: 90 },
      { ...page.messages[1]!, createdAt: 95, content: answer },
    ],
  });

  it('needs no review, keeps the saved text and gains the dates', async () => {
    const repo = fresh();
    await receive(repo, [page]);
    expect(await receive(repo, [inExport()], { importing: true })).toMatchObject({ added: 0, updated: 1, review: 0 });
    const saved = (await repo.get(page.id))!;
    expect(saved.messages.map((m) => m.content)).toEqual(page.messages.map((m) => m.content));
    expect(saved.messages.map((m) => m.createdAt)).toEqual([90, 95]);
    expect(saved.updatedAt).toBe(100);
    expect(await repo.database.recovery.count()).toBe(0);
    expect(await receive(repo, [inExport()], { importing: true })).toMatchObject({ unchanged: 1, review: 0 });
    expect(await repo.count()).toBe(1);
  });

  it('works the other way round, and with automatic saving', async () => {
    const repo = fresh();
    await receive(repo, [inExport()], { importing: true });
    expect(await receive(repo, [page], { appendNew: true })).toMatchObject({ unchanged: 1, review: 0 });
    expect(await repo.get(page.id)).toEqual(inExport());
  });

  it('adds new messages at the end', async () => {
    const repo = fresh();
    await receive(repo, [page]);
    const longer = inExport();
    longer.messages.push({ id: 'q2', role: 'user', content: 'And then?' });
    expect(await receive(repo, [longer], { importing: true })).toMatchObject({ updated: 1, review: 0 });
    expect((await repo.get(page.id))!.messages).toHaveLength(3);
  });

  it('still asks when a word changed', async () => {
    const repo = fresh();
    await receive(repo, [page]);
    expect(await receive(repo, [inExport('Something else')], { importing: true })).toMatchObject({ review: 1 });
    expect(await repo.get(page.id)).toEqual(page);
  });

  it('leaves out an older backup that is only written differently', async () => {
    const repo = fresh();
    const longer = { ...page, messages: [...page.messages, { id: 'q2', role: 'user' as const, content: 'And then?' }] };
    await receive(repo, [longer]);
    expect(await mergeBackup(repo, { conversations: [inExport()] })).toMatchObject({ review: 0 });
    expect(await repo.get(page.id)).toEqual(longer);
  });
});
