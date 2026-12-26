import { Children, isValidElement, memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import ReactMarkdown, { type Components, type Options } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cx } from './cx';
import { textOf, type HastNode } from './markdown/hast';
import { rehypeMarks, type MarkSpec } from './markdown/marks';
import { rehypeTasks } from './markdown/tasks';
import { joinImageCaptions } from './markdown/captions';
import { remarkHtmlAsText, safeUrl } from './markdown/safety';
import { canHighlight, languageOf, tokenize } from './markdown/syntax';

export type { MarkSpec } from './markdown/marks';

export interface MarkdownProps {
  /** Untrusted Markdown, e.g. a message from an imported conversation. */
  source: string;
  /** Passages to highlight inline. */
  marks?: readonly MarkSpec[];
  /** Receives the ids of marks that were found and drawn. */
  onMarksPlaced?: (ids: Set<string>) => void;
  onMarkActivate?: (id: string) => void;
  /** Copies a code block. Defaults to the Clipboard API. */
  onCopyCode?: (code: string) => Promise<void>;
  /**
   * Pictures kept on this device, by the link the Markdown uses. Each value must be a `blob:` address
   * the host made from stored bytes. A picture with no entry is never loaded from its link.
   */
  images?: Readonly<Record<string, string>>;
  /**
   * Turns an address of the app's own into a place in the app (`#/…`). Anything else it returns is
   * ignored, and every other link is treated as untrusted as before.
   */
  resolveLink?: (address: string) => string | undefined;
  /** Lets the to-dos be ticked. Receives which one, from the top, and what it became. Without it they only show. */
  onTask?: (index: number, done: boolean) => void;
  className?: string;
}

/** The fence's language and, when the block is plain text, its tokens. Blocks carrying highlights stay as they are. */
function highlighted(children: ReactNode, code: string): { lang?: string; body: ReactNode } {
  const only = Children.toArray(children)[0];
  const props = isValidElement(only) ? (only.props as { className?: string; children?: ReactNode }) : undefined;
  const lang = languageOf(props?.className);
  if (!props || !lang || !canHighlight(lang) || typeof props.children !== 'string') return { lang, body: children };
  return {
    lang,
    body: (
      <code className={props.className}>
        {tokenize(code + (props.children.endsWith('\n') ? '\n' : ''), lang).map((t, i) =>
          t.kind ? (
            <span key={i} className={`ys-syn ys-syn--${t.kind}`}>
              {t.text}
            </span>
          ) : (
            t.text
          ),
        )}
      </code>
    ),
  };
}

function CodeBlock({ code, children, onCopy }: { code: string; children: ReactNode; onCopy: (code: string) => Promise<void> }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const t = setTimeout(() => setState('idle'), 2000);
    return () => clearTimeout(t);
  }, [state]);
  const only = Children.toArray(children)[0];
  const lang = languageOf(isValidElement(only) ? (only.props as { className?: string }).className : undefined);
  const { body } = useMemo(() => highlighted(children, code), [children, code]);
  return (
    <div className="ys-md-code">
      <div className="ys-md-code__bar">
        <span className="ys-md-code__lang">{lang ?? 'code'}</span>
        <button
          type="button"
          className="ys-md-code__copy"
          onClick={() => onCopy(code).then(() => setState('copied'), () => setState('failed'))}
        >
          {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : 'Copy'}
          <span className="ys-visually-hidden"> code</span>
        </button>
      </div>
      <span className="ys-visually-hidden" aria-live="polite">
        {state === 'copied' ? 'Code copied' : ''}
      </span>
      <pre tabIndex={0}>{body}</pre>
    </div>
  );
}

const defaultCopy = (text: string) => navigator.clipboard.writeText(text);

/**
 * Renders untrusted Markdown safely:
 * - raw HTML is shown as text (no rehype-raw), so no element or attribute from the source
 *   ever reaches the DOM;
 * - links keep only http(s)/mailto, open in a new tab with rel="noopener noreferrer nofollow";
 * - images are never loaded from their link (a remote image would tell a server you read the
 *   chat); the alt text is shown instead, unless the host supplies a copy kept on this device;
 * - code blocks get a copy button and light syntax colours from a small built-in tokenizer
 *   (text spans only, no HTML).
 */
export const Markdown = memo(function Markdown({
  source,
  marks,
  onMarksPlaced,
  onMarkActivate,
  onCopyCode = defaultCopy,
  images,
  resolveLink,
  onTask,
  className,
}: MarkdownProps) {
  // The plugin runs while ReactMarkdown renders; the result is reported after commit, and
  // only when the set of placed marks actually changed.
  const markdown = useMemo(() => joinImageCaptions(source), [source]);
  const placedRef = useRef<Set<string>>(new Set());
  const reportedRef = useRef<string | null>(null);
  const rehypePlugins = useMemo<Options['rehypePlugins']>(() => {
    type Plugin = NonNullable<Options['rehypePlugins']>[number];
    const tasks = rehypeTasks as unknown as Plugin;
    if (!marks?.length) return [tasks];
    const plugin = () => rehypeMarks({ marks, report: (ids) => (placedRef.current = ids) });
    return [tasks, plugin as unknown as Plugin];
  }, [marks]);

  useEffect(() => {
    const placed = marks?.length ? placedRef.current : new Set<string>();
    const key = [...placed].sort().join('|');
    if (key === reportedRef.current) return;
    reportedRef.current = key;
    onMarksPlaced?.(placed);
  });

  const components = useMemo<Components>(
    () => ({
      a: ({ href, children }) =>
        href?.startsWith('#/') ? (
          <a href={href}>{children}</a>
        ) : href ? (
          <a href={href} target="_blank" rel="noopener noreferrer nofollow">
            {children}
          </a>
        ) : (
          <span className="ys-md-link-removed">{children}</span>
        ),
      img: ({ alt, src }) => {
        const local = typeof src === 'string' ? images?.[src] : undefined;
        if (local?.startsWith('blob:')) return <img className="ys-md-picture" src={local} alt={alt ?? ''} loading="lazy" />;
        return (
          <span className="ys-md-image">
            <span aria-hidden="true">▧ </span>
            Image not loaded{alt ? `: ${alt}` : ''}
          </span>
        );
      },
      pre: ({ node, children }) => (
        <CodeBlock code={node ? textOf(node as unknown as HastNode).replace(/\n$/, '') : ''} onCopy={onCopyCode}>
          {children}
        </CodeBlock>
      ),
      input: ({ node, checked, 'aria-label': label }) => (
        <input type="checkbox" checked={!!checked} aria-label={label} disabled={!onTask} readOnly={!onTask} onChange={onTask && ((e) => onTask(Number(node?.properties.dataTask), e.target.checked))} />
      ),
      table: ({ children }) => (
        <div className="ys-md-table" tabIndex={0} role="region" aria-label="Table">
          <table>{children}</table>
        </div>
      ),
    }),
    [onCopyCode, images, onTask],
  );

  const findMark = (target: EventTarget) =>
    target instanceof Element ? target.closest<HTMLElement>('[data-mark-id]')?.dataset.markId : undefined;

  return (
    <div
      className={cx('ys-markdown', className)}
      onClick={
        onMarkActivate
          ? (e: MouseEvent) => {
              const id = findMark(e.target);
              if (id) onMarkActivate(id);
            }
          : undefined
      }
      onKeyDown={
        onMarkActivate
          ? (e: KeyboardEvent) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              const id = findMark(e.target);
              if (id) {
                e.preventDefault();
                onMarkActivate(id);
              }
            }
          : undefined
      }
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkHtmlAsText]}
        rehypePlugins={rehypePlugins}
        urlTransform={(url) => {
          const place = resolveLink?.(url);
          return place?.startsWith('#/') ? place : safeUrl(url);
        }}
        components={components}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
});
