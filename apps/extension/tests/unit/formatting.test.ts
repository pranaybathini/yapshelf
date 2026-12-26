// @vitest-environment happy-dom
import { richMarkdown } from '../../src/adapters/html-to-markdown';

function convert(html: string) {
  const el = document.createElement('div');
  el.innerHTML = html;
  return richMarkdown(el, 'https://chatgpt.com/c/testchat');
}

it('keeps a single physical line per table row, escaping literal pipes and retaining empty cells', () => {
  expect(convert(`<table><thead><tr><th><div><p>Name</p></div></th><th align="right">Value</th><th></th></tr></thead>
    <tbody><tr><td><p><strong>Alpha</strong></p><p>Beta</p></td><td><div><code>a|b</code><br>42</div></td><td>x|y</td></tr></tbody></table>`))
    .toBe('| Name | Value |  |\n| --- | ---: | --- |\n| **Alpha** Beta | `a\\|b` 42 | x\\|y |');
});

it('keeps headings, nested lists, citation links, images and a single TeX source', () => {
  const text = convert(`<h2>Summary</h2><ul><li>One<ul><li>Two</li></ul></li></ul>
    <p><button><a href="/source" aria-label="Source 1"></a></button><img alt="Plot" src="/plot.png"></p>
    <span class="katex"><math><semantics><mi>x</mi><annotation encoding="application/x-tex">x^2</annotation></semantics></math><span aria-hidden="true">x2</span></span>`);
  expect(text).toMatch(/^## Summary\n\n- +One\n {2,}- +Two/);
  expect(text).toContain('[Source 1](https://chatgpt.com/source)');
  expect(text).toContain('![Plot](https://chatgpt.com/plot.png)');
  expect(text).toMatch(/\$x\^2\$$/);
});

it('keeps which tasks are done, also when each task is its own paragraph', () => {
  const box = (done: boolean) => `<input type="checkbox" disabled ${done ? 'checked' : ''}>`;
  const lines = (html: string) => convert(html).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const both = ['- [ ] Dig', '- [x] Water'];
  expect(lines(`<ul><li>${box(false)} Dig</li><li>${box(true)} Water</li></ul>`)).toEqual(both);
  expect(lines(`<ul><li><p>${box(false)} Dig</p></li><li><p>${box(true)} Water</p></li></ul>`)).toEqual(both);
  expect(lines(`<ul><li><label>${box(false)} Dig</label></li><li><label>${box(true)} Water</label></li></ul>`)).toEqual(both);
  // A box that is not part of a list is a control of the page.
  expect(convert(`<p>${box(true)} Remember me</p>`)).toBe('Remember me');
});
