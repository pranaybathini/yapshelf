import { HIGHLIGHT_TYPES, KNOWLEDGE_LABELS, type HighlightType } from '@yapshelf/core/model';
import { selectionTarget, type MessageTarget } from '../adapters/locate';
import type { ProviderAdapter } from '../adapters/types';
import { ownKeys } from '../ui/own-keys';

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
 * - The open panel is a modal dialog and keeps its own keys. Some sites move the focus or every
 *   key to their message box, and the comment would be typed into the chat instead.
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
.wrap { --surface: #fff; --ink: #15223a; --line: #becbe0; --subtle: #edf2fa; position: fixed; z-index: 2147483646; color: var(--ink); font-size: 13px; line-height: 1.45; }
dialog { position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; overflow: hidden; color: inherit; background: transparent; }
dialog::backdrop { background: transparent; }
.trigger, .panel { border: 1px solid #314363; border-radius: 13px; box-shadow: 0 7px 24px #101c3540; }
.trigger { display: inline-flex; align-items: center; gap: 7px; padding: 7px 12px; cursor: pointer; color: #fff; background: #16233a; font-weight: 650; }
.trigger:hover { background: #283d61; }
.dot { width: 10px; height: 12px; border-inline: 3px solid #aac8ff; transform: skew(-9deg); }
.panel { position: absolute; width: min(300px, calc(100vw - 16px)); max-height: calc(100dvh - 16px); overflow: auto; padding: 14px; background: var(--surface); display: grid; gap: 10px; }
.title { margin: -14px -14px 0; padding: 12px 14px; background: linear-gradient(115deg,#101b30,#304a79); color: white; font-size: 16px; font-weight: 650; }
.quote { margin: 0; padding-inline-start: 9px; border-inline-start: 3px solid #88a8d9; font-size: 12px; max-height: 3em; overflow: hidden; overflow-wrap: anywhere; }
.types { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.type, .btn { padding: 7px 10px; border: 1px solid var(--line); border-radius: 7px; background: var(--surface); color: inherit; cursor: pointer; font-size: 13px; }
.type { text-align: left; }
.type[aria-checked="true"] { border-color: #5276b2; background: var(--subtle); font-weight: 700; }
.type[aria-checked="true"]::after { content: '✓'; float: right; }
label { display: grid; gap: 4px; font-size: 12px; }
textarea { resize: vertical; min-height: 46px; border: 1px solid var(--line); border-radius: 8px; color: inherit; background: var(--surface); padding: 7px; }
.actions { display: flex; justify-content: flex-end; gap: 6px; }
.btn-primary { background: #264e8c; border-color: #264e8c; color: white; }
.btn:disabled { opacity: .6; }
.status { margin: 0; }
.status:empty { display: none; }
.status.error { color: #bc3b30; }
:focus-visible { outline: 3px solid #729ce3; outline-offset: 1px; }
@media (prefers-color-scheme: dark) {
  .wrap { --surface: #162034; --ink: #eff4ff; --line: #485978; --subtle: #2b4163; }
  .status.error { color: #ffaaa1; }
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
  let keys: AbortController | undefined;

  const mount = () => {
    if (!host.isConnected) (doc.body ?? doc.documentElement).appendChild(host);
  };

  const place = (box: HTMLElement, rect: { left: number; bottom: number; top: number; right: number } | null) => {
    const view = doc.defaultView;
    const width = view?.innerWidth ?? 1024;
    const height = view?.innerHeight ?? 768;
    const bounds = box.getBoundingClientRect();
    const left = Math.max(8, Math.min((rect?.right ?? width / 2) - 40, width - bounds.width - 8));
    const below = (rect?.bottom ?? height / 3) + 8;
    const top = below + bounds.height + 8 <= height ? below : Math.max(8, Math.min((rect?.top ?? height) - bounds.height - 8, height - bounds.height - 8));
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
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
    keys?.abort();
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
    place(wrap, selectionRect());
  };

  const showPanel = (focus: boolean) => {
    if (!target) return;
    mount();
    panelOpen = true;
    const dialog = el(doc, 'dialog', { 'aria-label': 'Save highlight to YapShelf' });
    const panel = el(doc, 'div', { class: 'panel' });
    dialog.append(panel);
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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        hide();
        return;
      }
      if (!group.contains(root.activeElement)) return;
      const i = HIGHLIGHT_TYPES.indexOf(type);
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      select(HIGHLIGHT_TYPES[(i + step + HIGHLIGHT_TYPES.length) % HIGHLIGHT_TYPES.length]!, true);
    };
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
    panel.append(title, el(doc, 'blockquote', { class: 'quote' }, target.quote?.slice(0, 160)), group, label, status, actions);
    dialog.addEventListener('cancel', hide);
    dialog.addEventListener('pointerdown', (e) => {
      if (e.isTrusted && e.target === dialog) hide();
    });
    // Opening the dialog can move the page's selection, so its place is read first.
    const rect = selectionRect();
    wrap.replaceChildren(dialog);
    wrap.removeAttribute('hidden');
    keys?.abort();
    keys = new AbortController();
    ownKeys(host, onKey, keys.signal);
    dialog.showModal();
    select(type, focus);
    place(panel, rect);
  };

  const refresh = () => {
    if (panelOpen) return;
    const next = selectionTarget(adapter, doc, doc.getSelection());
    if (!next || !next.quote || next.quote.length < minLength) {
      hide();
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
