import { browser } from 'wxt/browser';
import { promptVariables, fillPrompt, type Prompt } from '@yapshelf/core/model';
import { ownKeys } from './own-keys';

type Entry = Pick<Prompt, 'id' | 'title' | 'tags' | 'body' | 'favoritedAt' | 'lastUsedAt'>;
// The message boxes of the supported sites. This only runs on those sites, and only opens for a
// lone "/", so the last entry can safely cover any rich text box a site gives the textbox role.
const selectors = [
  '#prompt-textarea',
  'textarea[name="prompt-textarea"]',
  'textarea#mobile-composer-prompt',
  'textarea#userInput',
  'textarea[data-testid="composer-input"]',
  'textarea#chat-input',
  'textarea[data-testid="tweetTextarea_0"]',
  '[contenteditable="true"]#ask-input',
  '[contenteditable="true"].ProseMirror',
  '[contenteditable="true"][data-testid="chat-input"]',
  '[contenteditable="true"][role="textbox"]',
].join(',');
const settle = () => new Promise((done) => setTimeout(done, 30));
// Copilot puts invisible characters behind a slash.
const read = (el: HTMLElement) => (el instanceof HTMLTextAreaElement ? el.value : el.innerText).replace(/\u200b|\u200c|\u2060|\ufeff/g, '');

export function installLauncher() {
  let enabled = true;
  let close: (() => void) | undefined;
  const watch = (event: Event) => {
    const target = event.target;
    if (
      !enabled ||
      !event.isTrusted ||
      (event as InputEvent).data !== '/' ||
      !(target instanceof HTMLElement) ||
      !target.matches(selectors)
    )
      return;
    // The site handles the key first. Moving the focus earlier would make some editors drop the slash.
    setTimeout(() => {
      if (enabled && !close && document.activeElement === target && read(target).trim() === '/') open(target);
    });
  };
  // Some editors cancel the key and write the text themselves, so only `beforeinput` is seen there.
  document.addEventListener('beforeinput', watch, true);
  document.addEventListener('input', watch, true);

  function open(editor: HTMLElement) {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'closed' });
    // A modal dialog makes the page inert. Some sites move the focus back to their message box on
    // any key or click, which would close the picker and type into the chat instead.
    const dialog = document.createElement('dialog');
    dialog.ariaLabel = 'YapShelf prompts';
    const panel = document.createElement('section');
    dialog.append(panel);
    const style = document.createElement('style');
    style.textContent = `
    :host { all:initial; position:fixed; inset:0; pointer-events:none; z-index:2147483647; }
    dialog{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;
      background:transparent;pointer-events:auto;overflow:hidden} dialog::backdrop{background:transparent}
    section{position:absolute;pointer-events:auto;background:#fffefa;color:#272822;font:14px/1.5 system-ui;
      border:1px solid #deddd6;border-radius:16px;padding:14px;box-shadow:0 12px 46px #1112;
      box-sizing:border-box;width:min(410px,96vw);max-height:46vh;overflow:auto;}
    button,input,textarea{display:block;box-sizing:border-box;width:100%;font:inherit;color:inherit;
      background:transparent;padding:8px;border:1px solid #deddd6;border-radius:8px;margin:4px 0;text-align:left}
    button{border:0;cursor:pointer;overflow-wrap:anywhere} button:hover,button.selected{background:#e6eef7;color:#174c80}
    :focus-visible{outline:2px solid #3463a8} pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}
    small{color:#666} button:last-child.primary{background:#244e77;color:white;text-align:center}
  `;
    root.append(style, dialog);
    document.documentElement.append(host);
    dialog.showModal();
    const rect = editor.getBoundingClientRect();
    panel.style.left = Math.max(6, Math.min(innerWidth - 418, rect.left)) + 'px';
    if (rect.top > innerHeight / 2) panel.style.bottom = innerHeight - rect.top + 6 + 'px';
    else panel.style.top = Math.min(innerHeight / 2, rect.bottom + 6) + 'px';
    const controller = new AbortController();
    const dismiss = () => {
      controller.abort();
      host.remove();
      close = undefined;
    };
    close = dismiss;
    dialog.addEventListener('pointerdown', (e) => {
      if (e.target === dialog) dismiss();
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dismiss();
        editor.focus();
      } else if (root.activeElement === query) pick(e);
    };
    ownKeys(host, onKey, controller.signal);
    dialog.addEventListener('cancel', dismiss);
    window.addEventListener('popstate', dismiss, { signal: controller.signal });
    const initialUrl = location.href;
    const heading = document.createElement('strong');
    heading.textContent = 'YapShelf · Prompts';
    const query = document.createElement('input');
    query.placeholder = 'Search saved prompts';
    query.ariaLabel = query.placeholder;
    const list = document.createElement('div');
    list.textContent = 'Loading…';
    const help = document.createElement('small');
    help.textContent = '↑ ↓ Choose   ·   Enter Select   ·   Esc Keep slash';
    panel.append(heading, query, list, help);
    query.focus({ preventScroll: true });
    let rows: Entry[] = [];
    let matches: Entry[] = [];
    let index = 0;
    const button = (label: string, action: () => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.onclick = (e) => {
        if (e.isTrusted) action();
      };
      return b;
    };
    function choose(row: Entry) {
      const back = button('← All prompts', () => {
        panel.replaceChildren(heading, query, list, help);
        query.focus();
      });
      const preview = document.createElement('pre');
      const fields = promptVariables(row.body).map((name) => {
        const input = document.createElement('textarea');
        input.rows = 2;
        input.placeholder = name;
        input.ariaLabel = name;
        return { name, input };
      });
      const insert = button('Insert into chat', () => void insertText());
      const insertText = async () => {
        if (!editor.isConnected || location.href !== initialUrl || read(editor).trim() !== '/') {
          dismiss();
          return;
        }
        const text = preview.textContent ?? '';
        insert.disabled = true;
        dialog.close();
        editor.focus();
        if (editor instanceof HTMLTextAreaElement) editor.select();
        else getSelection()?.selectAllChildren(editor);
        // Some editors keep their own selection and hear about this one a moment later.
        await settle();
        const accepted = document.activeElement === editor && document.execCommand('insertText', false, text);
        await settle();
        if (accepted && read(editor).trim() !== '/') {
          dismiss();
          void browser.runtime.sendMessage({ type: 'ys:prompt-used', id: row.id }).catch(() => {});
          return;
        }
        const fallback = document.createElement('textarea');
        fallback.value = text;
        fallback.ariaLabel = 'Select and copy the prompt';
        panel.replaceChildren('This editor blocked insertion. Copy the prompt and paste it manually.', fallback);
        dialog.showModal();
        fallback.focus();
        fallback.select();
      };
      insert.className = 'primary';
      function refresh() {
        preview.textContent = fillPrompt(row.body, Object.fromEntries(fields.map((f) => [f.name, f.input.value])));
      }
      fields.forEach((f) => {
        f.input.oninput = refresh;
      });
      refresh();
      panel.replaceChildren(back, ...fields.map((f) => f.input), preview, insert);
      (fields[0]?.input ?? insert).focus();
    }
    function render() {
      const q = query.value.trim().toLowerCase();
      matches = rows.filter((r) => [r.title, ...(r.tags ?? []), r.body].some((t) => t.toLowerCase().includes(q)));
      list.replaceChildren(
        ...matches.map((row, i) => {
          const b = button(row.title, () => choose(row));
          if (i === index) b.className = 'selected';
          return b;
        }),
      );
      if (!matches.length)
        list.textContent = rows.length ? 'No matching prompts.' : 'Save a prompt in YapShelf to use it here.';
    }
    query.oninput = () => {
      index = 0;
      render();
    };
    function pick(e: KeyboardEvent) {
      const count = list.childElementCount;
      if (!count) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        const match = matches[index];
        if (match) choose(match);
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        index = (index + (e.key === 'ArrowUp' ? -1 : 1) + count) % count;
        render();
        list.children[index]?.scrollIntoView({ block: 'nearest' });
      }
    }
    void browser.runtime
      .sendMessage({ type: 'ys:prompt-menu' })
      .then((result) => {
        if (!Array.isArray(result)) throw Error();
        rows = (result as Entry[]).sort(
          (a, b) => Number(!!b.favoritedAt) - Number(!!a.favoritedAt) || (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0),
        );
        render();
      })
      .catch(() => {
        list.textContent = 'Could not read prompts. Reload this tab.';
      });
  }
  return (on: boolean) => {
    enabled = on;
    if (!on) close?.();
  };
}
