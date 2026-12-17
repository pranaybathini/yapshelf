import { browser } from 'wxt/browser';
import { promptVariables, fillPrompt, type Prompt } from '@yapshelf/core/model';

type Entry = Pick<Prompt, 'id' | 'title' | 'tags' | 'body' | 'favoritedAt' | 'lastUsedAt'>;
const selectors =
  '#prompt-textarea,textarea[name="prompt-textarea"],[contenteditable="true"].ProseMirror,[contenteditable="true"][data-testid="chat-input"]';
const read = (el: HTMLElement) => (el instanceof HTMLTextAreaElement ? el.value : el.innerText);

export function installLauncher() {
  let enabled = true;
  let close: (() => void) | undefined;
  document.addEventListener(
    'input',
    (event) => {
      const target = event.target;
      if (
        !enabled ||
        !event.isTrusted ||
        (event as InputEvent).data !== '/' ||
        !(target instanceof HTMLElement) ||
        !target.matches(selectors) ||
        document.activeElement !== target ||
        read(target).trim() !== '/'
      )
        return;
      const editor = target;
      close?.();
      const host = document.createElement('div');
      const root = host.attachShadow({ mode: 'closed' });
      const panel = document.createElement('section');
      panel.role = 'dialog';
      panel.ariaLabel = 'YapShelf prompts';
      const style = document.createElement('style');
      style.textContent = `
      :host { all:initial; position:fixed; inset:0; pointer-events:none; z-index:2147483647; }
      section{position:absolute;pointer-events:auto;background:#fffefa;color:#272822;font:14px/1.5 system-ui;
        border:1px solid #deddd6;border-radius:16px;padding:14px;box-shadow:0 12px 46px #1112;
        box-sizing:border-box;width:min(410px,96vw);max-height:46vh;overflow:auto;}
      button,input,textarea{display:block;box-sizing:border-box;width:100%;font:inherit;color:inherit;
        background:transparent;padding:8px;border:1px solid #deddd6;border-radius:8px;margin:4px 0;text-align:left}
      button{border:0;cursor:pointer;overflow-wrap:anywhere} button:hover,button.selected{background:#e6eef7;color:#174c80}
      :focus-visible{outline:2px solid #3463a8} pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}
      small{color:#666} button:last-child.primary{background:#244e77;color:white;text-align:center}
    `;
      root.append(style, panel);
      document.documentElement.append(host);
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
      document.addEventListener(
        'pointerdown',
        (e) => {
          if (e.target !== host) dismiss();
        },
        { capture: true, signal: controller.signal },
      );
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
      panel.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          dismiss();
          editor.focus();
        }
      });
      panel.addEventListener('focusout', () =>
        setTimeout(() => {
          if (!root.activeElement && host.isConnected) dismiss();
        }),
      );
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
        const insert = button('Insert into chat', () => {
          if (!editor.isConnected || location.href !== initialUrl || read(editor).trim() !== '/') {
            dismiss();
            return;
          }
          const text = preview.textContent ?? '';
          editor.focus();
          if (editor instanceof HTMLTextAreaElement) editor.select();
          else {
            const range = document.createRange();
            range.selectNodeContents(editor);
            const selection = getSelection();
            selection?.removeAllRanges();
            selection?.addRange(range);
          }
          if (document.execCommand('insertText', false, text)) {
            dismiss();
            void browser.runtime.sendMessage({ type: 'ys:prompt-used', id: row.id }).catch(() => {});
          } else {
            const fallback = document.createElement('textarea');
            fallback.value = text;
            fallback.ariaLabel = 'Select and copy the prompt';
            panel.replaceChildren('This editor blocked insertion. Copy the prompt and paste it manually.', fallback);
            fallback.focus();
            fallback.select();
          }
        });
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
      query.onkeydown = (e) => {
        if (!e.isTrusted || e.isComposing) return;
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
      };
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
    },
    true,
  );
  return (on: boolean) => {
    enabled = on;
    if (!on) close?.();
  };
}
