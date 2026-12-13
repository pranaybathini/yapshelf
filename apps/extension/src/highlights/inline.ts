import { HIGHLIGHT_TYPES, KNOWLEDGE_LABELS, type HighlightType } from '@yapshelf/core/model';
import { selectionTarget, type MessageTarget } from '../adapters/locate';
import type { ProviderAdapter } from '../adapters/types';

/**
 * The small "Highlight" button that appears next to a text selection inside a chat
 * message, and the panel it opens (type, optional comment, save).
 *
 * Safety and manners on someone else's page:
 * - Everything lives in a closed shadow root, so the page's CSS cannot restyle it and
 *   page scripts cannot reach into it. Only text we write is shown (textContent).
 * - Clicks and keys must be real user input (`isTrusted`); a page cannot save on its own.
 * - Nothing is shown unless the selection sits inside one message. Escape, scrolling or
 *   clearing the selection hides it. It takes no focus unless the user opens it.
 */

export interface SaveOutcome {
  ok: boolean;
  /** Short text for the panel, e.g. "Saved as Decision" or the error. */
  message: string;
}

export interface HighlighterOptions {
  adapter: ProviderAdapter;
  doc: Document;
  save(type: HighlightType, target: MessageTarget, comment: string): Promise<SaveOutcome>;
  /** Minimum selected characters before the button shows. */
  minLength?: number;
}

export interface Highlighter {
  /** Opens the panel for the current selection and focuses it (keyboard command). */
  openPanel(): boolean;
  /** Re-evaluates the selection; called on selection changes. */
  refresh(): void;
  hide(): void;
  destroy(): void;
  /** For tests: the shadow root. */
  readonly root: ShadowRoot;
}

const STYLE = `
:host { all: initial; }
* { box-sizing: border-box; font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
.wrap { position: fixed; z-index: 2147483646; color: #1c1b19; font-size: 13px; line-height: 1.4; }
.trigger, .panel { background: #ffffff; border: 1px solid #cfc8b9; border-radius: 10px; box-shadow: 0 8px 24px rgb(28 27 25 / 14%); }
.trigger { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; cursor: pointer; color: #2b5e50; font-weight: 600; font-size: 12.5px; }
.trigger:hover { background: #e1ece7; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #2b5e50; }
.panel { width: 280px; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
.title { margin: 0; font-weight: 600; font-size: 13px; }
.types { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.type { padding: 6px 8px; border: 1px solid #e2ddd2; border-radius: 8px; background: #f7f5f0; cursor: pointer; font-size: 12.5px; color: inherit; text-align: left; }
.type[aria-checked="true"] { border-color: #2b5e50; background: #e1ece7; color: #2b5e50; font-weight: 600; }
label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: #57534b; }
textarea { min-height: 56px; resize: vertical; padding: 6px 8px; border: 1px solid #e2ddd2; border-radius: 8px; font-size: 12.5px; color: inherit; background: #ffffff; }
.actions { display: flex; justify-content: flex-end; gap: 6px; }
.btn { padding: 5px 12px; border-radius: 8px; border: 1px solid #e2ddd2; background: #ffffff; cursor: pointer; font-size: 12.5px; font-weight: 500; color: inherit; }
.btn-primary { background: #2b5e50; border-color: #2b5e50; color: #ffffff; }
.btn:disabled { opacity: 0.6; cursor: default; }
.status { margin: 0; font-size: 12px; min-height: 1em; }
.status.error { color: #b42318; }
.status.ok { color: #1f7a4a; }
:focus-visible { outline: none; box-shadow: 0 0 0 3px rgb(43 94 80 / 40%); }
@media (prefers-color-scheme: dark) {
  .wrap { color: #eeebe4; }
  .trigger, .panel { background: #1c1b19; border-color: #46433c; }
  .trigger { color: #86c2ad; }
  .trigger:hover { background: #20332c; }
  .dot { background: #86c2ad; }
  .type { background: #242320; border-color: #33312c; }
  .type[aria-checked="true"] { border-color: #86c2ad; background: #20332c; color: #86c2ad; }
  label { color: #b6b0a5; }
  textarea, .btn { background: #242320; border-color: #33312c; }
  .btn-primary { background: #86c2ad; border-color: #86c2ad; color: #0e1c17; }
  .status.error { color: #f08a80; }
  .status.ok { color: #6fcf97; }
}
`;

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, attrs: Record<string, string> = {}, text?: string): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createHighlighter(options: HighlighterOptions): Highlighter {
  const { adapter, doc, save } = options;
  const minLength = options.minLength ?? 3;
  const host = el(doc, 'div', { 'data-yapshelf': 'highlighter' });
  const root = host.attachShadow({ mode: 'closed' });
  const style = el(doc, 'style', {}, STYLE);
  const wrap = el(doc, 'div', { class: 'wrap', hidden: '' });
  root.append(style, wrap);

  let target: MessageTarget | null = null;
  let type: HighlightType = 'note';
  let panelOpen = false;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;

  const mount = () => {
    if (!host.isConnected) (doc.body ?? doc.documentElement).appendChild(host);
  };

  const place = (rect: { left: number; bottom: number; top: number; right: number } | null) => {
    const view = doc.defaultView;
    const width = view?.innerWidth ?? 1024;
    const height = view?.innerHeight ?? 768;
    const left = Math.max(8, Math.min((rect?.right ?? width / 2) - 40, width - 300));
    const below = (rect?.bottom ?? height / 3) + 8;
    const top = below + 260 > height && rect ? Math.max(8, rect.top - 8 - (panelOpen ? 260 : 36)) : below;
    wrap.style.left = `${left}px`;
    wrap.style.top = `${top}px`;
  };

  const selectionRect = () => {
    const sel = doc.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    return typeof range.getBoundingClientRect === 'function' ? range.getBoundingClientRect() : null;
  };

  const hide = () => {
    panelOpen = false;
    target = null;
    clearTimeout(hideTimer);
    wrap.replaceChildren();
    wrap.setAttribute('hidden', '');
  };

  const showTrigger = () => {
    mount();
    panelOpen = false;
    const button = el(doc, 'button', { type: 'button', class: 'trigger', 'aria-label': 'Save this passage to YapShelf' });
    button.append(el(doc, 'span', { class: 'dot', 'aria-hidden': 'true' }), doc.createTextNode('Highlight'));
    // Keep the page's selection: a mousedown on a button would otherwise clear it.
    button.addEventListener('mousedown', (e) => e.preventDefault());
    button.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      showPanel(true);
    });
    wrap.replaceChildren(button);
    wrap.removeAttribute('hidden');
    place(selectionRect());
  };

  const showPanel = (focus: boolean) => {
    if (!target) return;
    mount();
    panelOpen = true;
    const panel = el(doc, 'div', { class: 'panel', role: 'dialog', 'aria-label': 'Save highlight to YapShelf' });
    const title = el(doc, 'p', { class: 'title' }, 'Save to YapShelf as');
    const group = el(doc, 'div', { class: 'types', role: 'radiogroup', 'aria-label': 'Highlight type' });
    const radios = HIGHLIGHT_TYPES.map((t) => {
      const b = el(doc, 'button', { type: 'button', class: 'type', role: 'radio', 'data-type': t }, KNOWLEDGE_LABELS[t]);
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', (e) => {
        if (!e.isTrusted) return;
        select(t, true);
      });
      return b;
    });
    const select = (t: HighlightType, moveFocus: boolean) => {
      type = t;
      for (const r of radios) {
        const on = r.dataset.type === t;
        r.setAttribute('aria-checked', String(on));
        r.tabIndex = on ? 0 : -1;
        if (on && moveFocus) r.focus();
      }
    };
    group.addEventListener('keydown', (e) => {
      if (!e.isTrusted) return;
      const i = HIGHLIGHT_TYPES.indexOf(type);
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      select(HIGHLIGHT_TYPES[(i + step + HIGHLIGHT_TYPES.length) % HIGHLIGHT_TYPES.length]!, true);
    });
    group.append(...radios);
    const label = el(doc, 'label', {}, 'Comment (optional)');
    const textarea = el(doc, 'textarea', { maxlength: '5000', rows: '2' });
    label.append(textarea);
    const status = el(doc, 'p', { class: 'status', role: 'status', 'aria-live': 'polite' });
    const cancel = el(doc, 'button', { type: 'button', class: 'btn' }, 'Cancel');
    const submit = el(doc, 'button', { type: 'button', class: 'btn btn-primary' }, 'Save');
    cancel.addEventListener('click', (e) => {
      if (e.isTrusted) hide();
    });
    submit.addEventListener('click', (e) => {
      if (!e.isTrusted || !target) return;
      submit.disabled = true;
      status.className = 'status';
      status.textContent = 'Saving…';
      void save(type, target, textarea.value).then(
        (outcome) => {
          status.className = `status ${outcome.ok ? 'ok' : 'error'}`;
          status.textContent = outcome.message;
          submit.disabled = false;
          if (outcome.ok) hideTimer = setTimeout(hide, 2_500);
        },
        () => {
          status.className = 'status error';
          status.textContent = 'Saving failed. Reload the page and try again.';
          submit.disabled = false;
        },
      );
    });
    const actions = el(doc, 'div', { class: 'actions' });
    actions.append(cancel, submit);
    panel.append(title, group, label, status, actions);
    panel.addEventListener('keydown', (e) => {
      if (e.isTrusted && e.key === 'Escape') {
        e.stopPropagation();
        hide();
      }
    });
    wrap.replaceChildren(panel);
    wrap.removeAttribute('hidden');
    select(type, focus);
    place(selectionRect());
  };

  const focusInside = () => host.matches(':focus-within') || root.activeElement !== null;

  const refresh = () => {
    if (panelOpen && focusInside()) return;
    const next = selectionTarget(adapter, doc, doc.getSelection());
    if (!next || !next.quote || next.quote.length < minLength) {
      if (!panelOpen || !focusInside()) hide();
      return;
    }
    target = next;
    showTrigger();
  };

  const onScroll = () => {
    if (!panelOpen) hide();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !wrap.hasAttribute('hidden') && !panelOpen) hide();
  };
  doc.addEventListener('scroll', onScroll, { passive: true, capture: true });
  doc.addEventListener('keydown', onKey);

  return {
    root,
    refresh,
    hide,
    openPanel() {
      const next = selectionTarget(adapter, doc, doc.getSelection());
      if (!next?.quote) return false;
      target = next;
      showPanel(true);
      return true;
    },
    destroy() {
      hide();
      doc.removeEventListener('scroll', onScroll, { capture: true });
      doc.removeEventListener('keydown', onKey);
      host.remove();
    },
  };
}
