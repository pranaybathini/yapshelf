import type { Notice } from '../core/notice';

const STYLE = `
:host { all: initial; }
.box { position: fixed; z-index: 2147483646; right: 16px; top: 72px; max-width: min(360px, calc(100vw - 32px)); pointer-events: none; }
.note { --surface: #fff; --ink: #15223a; --line: #becbe0; --mark: #2b5e50; pointer-events: auto; display: flex; align-items: flex-start; gap: 10px; padding: 12px 12px 12px 14px; border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 7px 24px #101c3540; color: var(--ink); background: var(--surface); font: 14px/1.45 ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
.note.warn { --mark: #946200; }
.note.error { --mark: #b42318; }
.note.busy { --mark: #51627f; }
.mark { width: 8px; height: 8px; margin-top: 6px; border-radius: 50%; background: var(--mark); flex: none; }
.text { margin: 0; overflow-wrap: anywhere; }
.close { flex: none; margin: -4px -4px 0 0; padding: 4px 8px; border: 0; border-radius: 6px; font: inherit; color: inherit; background: transparent; cursor: pointer; }
.close:hover { background: #7f8fae33; }
.close:focus-visible { outline: 3px solid #729ce3; outline-offset: 1px; }
@media (prefers-color-scheme: dark) {
  .note { --surface: #162034; --ink: #eff4ff; --line: #485978; --mark: #7cc7ae; }
  .note.warn { --mark: #f0bd5b; }
  .note.error { --mark: #ffaaa1; }
  .note.busy { --mark: #aebddb; }
}
`;

const SHOWN_MS = { busy: 90_000, ok: 5_000, warn: 9_000, error: 9_000 } as const;

export interface PageNotice {
  show(notice: Notice): void;
  /** For tests: the shadow root. */
  readonly root: ShadowRoot;
}

/**
 * One small note at the top right of the page, clear of the message box and its send button, for saves started without the popup: the toolbar badge
 * is easy to miss and is hidden when the extension is not pinned. It takes no focus, only shows
 * text, and lives in a closed shadow root like everything else YapShelf adds to a page.
 */
export function createNotice(doc: Document): PageNotice {
  const host = doc.createElement('div');
  host.setAttribute('data-yapshelf', 'notice');
  const root = host.attachShadow({ mode: 'closed' });
  const style = doc.createElement('style');
  style.textContent = STYLE;
  // The live region is on the page before its text, so screen readers announce the change.
  const box = doc.createElement('div');
  box.className = 'box';
  box.setAttribute('role', 'status');
  root.append(style, box);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const hide = () => {
    clearTimeout(timer);
    box.replaceChildren();
  };

  return {
    root,
    show({ tone, text }) {
      if (!host.isConnected) (doc.body ?? doc.documentElement).appendChild(host);
      hide();
      const note = doc.createElement('div');
      note.className = `note ${tone}`;
      const mark = doc.createElement('span');
      mark.className = 'mark';
      const words = doc.createElement('p');
      words.className = 'text';
      words.textContent = text;
      const close = doc.createElement('button');
      close.type = 'button';
      close.className = 'close';
      close.setAttribute('aria-label', 'Close');
      close.textContent = '×';
      close.addEventListener('click', hide);
      note.append(mark, words, close);
      box.append(note);
      timer = setTimeout(hide, SHOWN_MS[tone]);
    },
  };
}
