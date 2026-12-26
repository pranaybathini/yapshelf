import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { applyMarks, foldWithMap, Markdown, safeUrl } from '../src/index';

function html(source: string) {
  const { container } = render(<Markdown source={source} />);
  return container;
}

describe('Markdown safety', () => {
  it('shows raw HTML as text and never creates script or img elements', () => {
    const c = html('Hello <script>alert(1)</script> and <img src=x onerror="alert(2)"> done');
    expect(c.querySelector('script')).toBeNull();
    expect(c.querySelector('img')).toBeNull();
    expect(c.querySelector('[onerror]')).toBeNull();
    expect(c.textContent).toContain('<script>alert(1)</script>');
  });

  it('drops javascript:, data: and vbscript: links', () => {
    const c = html('[a](javascript:alert(1)) [b](data:text/html,<b>x</b>) [c](vbscript:msgbox) [d](JaVaScRiPt:alert(1))');
    expect(c.querySelectorAll('a')).toHaveLength(0);
    expect(c.textContent).toContain('a');
  });

  it('opens safe links in a new tab without referrer or opener', () => {
    const c = html('See [docs](https://example.com/x) and <https://example.org>');
    const links = c.querySelectorAll('a');
    expect(links).toHaveLength(2);
    for (const a of links) {
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toBe('noopener noreferrer nofollow');
    }
  });

  it('never loads Markdown images', () => {
    const c = html('![tracking pixel](https://tracker.example/p.gif)');
    expect(c.querySelector('img')).toBeNull();
    expect(c.textContent).toContain('Image not loaded: tracking pixel');
  });

  it('renders GFM tables and code blocks with a copy button', async () => {
    const onCopy = vi.fn(() => Promise.resolve());
    render(<Markdown source={'| a | b |\n|---|---|\n| 1 | 2 |\n\n```js\nconst x = 1;\n```'} onCopyCode={onCopy} />);
    expect(screen.getByRole('table')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Copy/ }));
    expect(onCopy).toHaveBeenCalledWith('const x = 1;');
    await screen.findByText('Copied');
  });

  it('safeUrl keeps only http(s) and mailto', () => {
    expect(safeUrl('https://a.example/x')).toBe('https://a.example/x');
    expect(safeUrl('mailto:a@b.example')).toBe('mailto:a@b.example');
    expect(safeUrl(' javascript:alert(1)')).toBe('');
    expect(safeUrl('/relative')).toBe('');
    expect(safeUrl('file:///etc/passwd')).toBe('');
  });
});

describe('Markdown marks', () => {
  it('wraps a quote that crosses formatting, ignoring case and spacing', () => {
    const onPlaced = vi.fn();
    const { container } = render(
      <Markdown
        source={'We decided to **use Postgres** for   the queue.'}
        marks={[
          { id: 'm1', quote: 'to use postgres for the', tone: 'decision', label: 'Decision' },
          { id: 'gone', quote: 'not in the text', tone: 'idea' },
        ]}
        onMarksPlaced={onPlaced}
      />,
    );
    const marks = container.querySelectorAll('mark[data-mark-id="m1"]');
    expect(marks.length).toBe(3);
    expect([...marks].map((m) => m.textContent).join('')).toBe('to use Postgres for   the');
    expect(marks[0]!.classList.contains('ys-mark--decision')).toBe(true);
    expect(marks[0]!.getAttribute('tabindex')).toBe('0');
    expect(onPlaced).toHaveBeenCalledWith(new Set(['m1']));
  });

  it('activates a mark with click and keyboard', () => {
    const onActivate = vi.fn();
    const { container } = render(
      <Markdown source="Alpha beta gamma" marks={[{ id: 'x', quote: 'beta', tone: 'note' }]} onMarkActivate={onActivate} />,
    );
    const mark = container.querySelector('mark')!;
    fireEvent.click(mark);
    fireEvent.keyDown(mark, { key: 'Enter' });
    expect(onActivate).toHaveBeenCalledTimes(2);
  });

  it('applyMarks reports what it placed', () => {
    const tree = {
      type: 'root' as const,
      children: [{ type: 'element' as const, tagName: 'p', properties: {}, children: [{ type: 'text' as const, value: 'one two three' }] }],
    };
    expect(applyMarks(tree, [{ id: 'a', quote: 'two', tone: 'idea' }])).toEqual(new Set(['a']));
  });

  it('foldWithMap collapses whitespace and keeps positions', () => {
    const { folded, map } = foldWithMap('  A\n\n b');
    expect(folded).toBe('a b');
    expect(map).toEqual([2, 3, 6]);
  });
});

it('renders saved ChatGPT images with paragraph breaks in older captions from local bytes', () => {
  const url = 'https://images.openai.com/static-rsc-4/abc_def-123?purpose=inline';
  const image = '![PostSyncer is not a scheduler\n\nit is a publishing platform\n\nCreator tools | Author](' + url + ')';
  const source = '**Business:** Creator growth.\n\n' + image + '\n\n**5. PostSyncer**\n\n~~~md\n' + image + '\n~~~';
  const { container, rerender } = render(<Markdown source={source} images={{ [url]: 'blob:local-picture' }} />);
  expect(container.querySelector('img')?.getAttribute('src')).toBe('blob:local-picture');
  expect(container.querySelector('img')?.alt).toBe('PostSyncer is not a scheduler it is a publishing platform Creator tools | Author');
  expect(container.querySelector('a')).toBeNull();
  expect(container.querySelector('code')?.textContent).toContain(image);
  rerender(<Markdown source={image} />);
  expect(container.querySelector('img')).toBeNull();
  expect(container.textContent).not.toContain(url);
});
