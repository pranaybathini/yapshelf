import { useCallback, useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { getDb } from '@yapshelf/core/db';
import type { ProbeTabResponse, SaveTabResponse } from '../../core/protocol';
import { PROVIDER_LABELS } from '@yapshelf/core/schema';
import { plural } from '../../ui/format';
import { askWorker, openLibrary } from '../../ui/runtime';

type State =
  | { phase: 'loading' }
  | { phase: 'probe'; tabId: number; probe: ProbeTabResponse }
  | { phase: 'saving'; tabId: number; probe: ProbeTabResponse }
  | { phase: 'done'; tabId: number; probe: ProbeTabResponse; result: SaveTabResponse };

async function activeTabId(): Promise<number | undefined> {
  // The browser tests open this page in a tab and pass the tab to act on.
  const fromQuery = Number(new URLSearchParams(location.search).get('tabId'));
  if (Number.isInteger(fromQuery) && fromQuery > 0) return fromQuery;
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab?.id;
}

export function Popup() {
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [count, setCount] = useState<number | null>(null);

  const refreshCount = useCallback(() => {
    getDb().conversations.count().then(setCount, () => setCount(null));
  }, []);

  useEffect(() => {
    refreshCount();
    void (async () => {
      const tabId = await activeTabId();
      if (tabId === undefined) {
        setState({ phase: 'probe', tabId: -1, probe: { ok: false, reason: 'unsupported' } });
        return;
      }
      const probe = await askWorker({ type: 'tk:probe-tab', tabId }).catch(
        () => ({ ok: false, reason: 'unsupported' }) as const,
      );
      setState({ phase: 'probe', tabId, probe });
    })();
  }, [refreshCount]);

  const save = async () => {
    if (state.phase === 'loading') return;
    const { tabId, probe } = state;
    setState({ phase: 'saving', tabId, probe });
    const result = await askWorker({ type: 'tk:save-tab', tabId }).catch(
      (): SaveTabResponse => ({ ok: false, error: 'Something went wrong. Try again.' }),
    );
    setState({ phase: 'done', tabId, probe, result });
    refreshCount();
  };

  return (
    <main className="popup">
      <header>
        <span className="logo">
          <img src="/icon/32.png" alt="" />
          Threadkeep
        </span>
        <span className="faint" data-testid="saved-count">
          {count === null ? '' : `${plural(count, 'chat')} saved`}
        </span>
      </header>

      <CurrentTab state={state} onSave={save} />

      <footer>
        <button type="button" className="btn" onClick={() => openLibrary()}>
          Open library
        </button>
        <span className="faint">
          <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> saves too
        </span>
      </footer>
    </main>
  );
}

function CurrentTab({ state, onSave }: { state: State; onSave: () => void }) {
  if (state.phase === 'loading') {
    return <section className="current muted">Checking this tab…</section>;
  }
  const { probe } = state;
  if (!probe.ok) {
    return (
      <section className="current">
        {probe.reason === 'reload' ? (
          <p className="muted" style={{ margin: 0 }}>
            Reload this page so Threadkeep can read it. Pages open before the extension was installed need one reload.
          </p>
        ) : (
          <>
            <p style={{ margin: 0 }}>Open a ChatGPT or Claude conversation to save it.</p>
            <p className="faint" style={{ margin: 0 }}>
              To bring in your whole history, import your ChatGPT or Claude export from the library.
            </p>
          </>
        )}
      </section>
    );
  }
  if (!probe.conversationId) {
    return (
      <section className="current">
        <span>
          <span className={`badge badge-${probe.provider}`}>{PROVIDER_LABELS[probe.provider]}</span>
        </span>
        <p className="muted" style={{ margin: 0 }}>
          Open a saved conversation to save it. A new chat can be saved after the first reply.
        </p>
      </section>
    );
  }
  const result = state.phase === 'done' ? state.result : undefined;
  return (
    <section className="current" aria-live="polite">
      <span>
        <span className={`badge badge-${probe.provider}`}>{PROVIDER_LABELS[probe.provider]}</span>
      </span>
      <p className="current-title">{probe.title || 'This conversation'}</p>
      <button
        type="button"
        className="btn btn-primary btn-block"
        onClick={onSave}
        disabled={state.phase === 'saving'}
        data-testid="save-button"
      >
        {state.phase === 'saving' ? 'Saving…' : result?.ok ? 'Save again' : 'Save this chat'}
      </button>
      {result && (
        <div className={`notice ${result.ok ? 'notice-ok' : 'notice-error'}`} role="status" data-testid="save-result">
          {result.ok ? (
            <>
              {result.status === 'unchanged'
                ? 'Already saved, nothing new.'
                : `${result.status === 'added' ? 'Saved' : 'Updated'}: ${plural(result.messageCount, 'message')}.`}{' '}
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  openLibrary(`#/c/${encodeURIComponent(result.id)}`);
                }}
              >
                View
              </a>
            </>
          ) : (
            result.error
          )}
        </div>
      )}
    </section>
  );
}
