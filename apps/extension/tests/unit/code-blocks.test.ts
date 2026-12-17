// @vitest-environment happy-dom
import { elementToMarkdown } from '../../src/adapters/html-to-markdown';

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
