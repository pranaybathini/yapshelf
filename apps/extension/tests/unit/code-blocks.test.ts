// @vitest-environment happy-dom
import { elementToMarkdown, selectionToMarkdown } from '../../src/adapters/html-to-markdown';

const md = (html: string) => {
  document.body.innerHTML = `<div id="r">${html}</div>`;
  return elementToMarkdown(document.getElementById('r')!);
};

describe('code blocks keep every line', () => {
  it('when an editor draws each line as its own block, including blank lines', () => {
    const lines = ['def f(x):', '    return x + 1', '', 'print(f(2))'];
    const cm = lines.map((l) => `<div class="cm-line">${l ? `<span>${l}</span>` : '<br>'}</div>`).join('');
    const html = `<pre><div><div>python</div><div><div class="cm-editor"><div class="cm-scroller"><div class="cm-content">${cm}</div></div></div></div></div></pre>`;
    expect(md(html)).toBe('```python\ndef f(x):\n    return x + 1\n\nprint(f(2))\n```');
  });

  it('when a line of code is a single word that looks like a language label', () => {
    const cm = ['import', 'os'].map((l) => `<div class="cm-line">${l}</div>`).join('');
    expect(md(`<pre><div><div>python</div><div class="cm-content">${cm}</div></div></pre>`)).toBe('```python\nimport\nos\n```');
  });

  it('when a <code> block holds one div per line', () => {
    expect(md('<pre><code class="language-js"><div>a()</div><div>b()</div></code></pre>')).toBe('```js\na()\nb()\n```');
  });

  it('when the code contains backticks', () => {
    expect(md('<pre><code>echo ```x```</code></pre>')).toBe('````\necho ```x```\n````');
  });
});

describe('ChatGPT code blocks drawn as an editor, with no <pre>', () => {
  const line = (text: string) => `<div class="cm-line">${text ? `<span>${text}</span>` : '<br>'}</div>`;
  const block = (shown: string[], full: string) =>
    `<p id="before">Here it is:</p><div data-language="python" data-chatgpt-copy-code="${full.replaceAll('"', '&quot;')}">` +
    '<div data-code-block="true" data-markdown-copy="code-block" data-language="python">' +
    '<div data-markdown-copy="exclude"><div>Python</div><button aria-label="Copy code">Copy</button></div>' +
    `<div class="cm-editor"><div class="cm-scroller"><div class="cm-content">${shown.map(line).join('')}</div></div></div></div></div><p>After</p>`;
  const code = ['plants = ["Rose"]', '', 'for p in plants:', '    print(p)'];

  it('keeps the language, blank lines and indentation', () => {
    expect(md(block(code, code.join('\n')))).toBe(`Here it is:\n\n\`\`\`python\n${code.join('\n')}\n\`\`\`\n\nAfter`);
  });

  it('keeps lines the editor has not drawn yet', () => {
    expect(md(block(code.slice(0, 2), code.join('\n')))).toContain(code.join('\n'));
  });

  it('saves only the selected lines of a selection that ends inside the block', () => {
    document.body.innerHTML = block(code, code.join('\n'));
    const lines = document.querySelectorAll('.cm-line');
    const range = document.createRange();
    range.setStart(document.getElementById('before')!.firstChild!, 0);
    range.setEnd(lines[2]!, 1);
    const selection = getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    expect(selectionToMarkdown(selection)).toBe('Here it is:\n\n```python\nplants = ["Rose"]\n\nfor p in plants:\n```');
  });
});
