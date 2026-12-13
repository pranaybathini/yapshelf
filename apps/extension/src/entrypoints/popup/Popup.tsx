import { useCallback, useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { getDb } from '@yapshelf/core/db';
import { conversationId as toConversationId, PROVIDER_LABELS } from '@yapshelf/core/schema';
import type { ProbeTabResponse, SaveTabResponse } from '../../core/protocol';
import { plural } from '../../ui/format';
import { backupReminder, readPrefs, setInlineHighlighter, type BackupReminder } from '../../ui/prefs';
import { conversationHash, SETTINGS_HASH } from '../../ui/library-routes';
import { askWorker, openLibrary } from '../../ui/runtime';
import { ConversationPanel } from './ConversationPanel';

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
  const [reminder, setReminder] = useState<BackupReminder | null>(null);
  const [inline, setInline] = useState<boolean | null>(null);
  // Bumped after a save so the project and highlight panel reloads.
  const [version, setVersion] = useState(0);

  const refreshCount = useCallback(() => {
    void (async () => {
      try {
        const [n, prefs] = await Promise.all([getDb().conversations.count(), readPrefs(browser.storage.local)]);
        setCount(n);
        setInline(prefs.inlineHighlighter);
        setReminder(backupReminder(n, prefs.lastBackupAt, Date.now()));
      } catch {
        setCount(null);
      }
    })();
  }, []);

  useEffect(() => {
    refreshCount();
    void (async () => {
      const tabId = await activeTabId();
      if (tabId === undefined) {
        setState({ phase: 'probe', tabId: -1, probe: { ok: false, reason: 'unsupported' } });
        return;
      }
      const probe = await askWorker({ type: 'tk:probe-tab', tabId }).catch(() => ({ ok: false, reason: 'unsupported' }) as const);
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
    setVersion((v) => v + 1);
    refreshCount();
  };

  return (
    <main className="popup">
      <header>
        <span className="logo">
          <img src="/icon/32.png" alt="" />
          YapShelf
        </span>
        <span className="faint" data-testid="saved-count">
          {count === null ? '' : `${plural(count, 'chat')} saved`}
        </span>
      </header>

      {reminder && count !== null && <BackupBanner reminder={reminder} count={count} />}

      <CurrentTab state={state} onSave={save} version={version} />

      <footer>
        <button type="button" className="btn" onClick={() => openLibrary()}>
          Open library
        </button>
        <span className="faint">
          <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> saves too
        </span>
      </footer>
      {inline !== null && (
        <label className="faint popup-pref">
          <input
            type="checkbox"
            checked={inline}
            onChange={(e) => {
              const on = e.currentTarget.checked;
              setInline(on);
              void setInlineHighlighter(browser.storage.local, on);
            }}
          />
          Show the Highlight button when I select text in a chat
        </label>
      )}
    </main>
  );
}

function BackupBanner({ reminder, count }: { reminder: BackupReminder; count: number }) {
  return (
    <section className="notice notice-warn stack-tight" data-testid="backup-reminder" aria-label="Backup reminder">
      <p style={{ margin: 0 }}>
        {reminder.daysSince === null
          ? `You have ${plural(count, 'chat')} saved and no backup yet.`
          : `Your last backup was ${plural(reminder.daysSince, 'day')} ago.`}{' '}
        Your library lives only in this browser, so keep a backup file somewhere safe.
      </p>
      <span>
        <button type="button" className="btn btn-small" onClick={() => openLibrary(SETTINGS_HASH)} data-testid="backup-now">
          Back up now
        </button>
      </span>
    </section>
  );
}

function CurrentTab({ state, onSave, version }: { state: State; onSave: () => void; version: number }) {
  if (state.phase === 'loading') {
    return <section className="current muted">Checking this tab…</section>;
  }
  const { probe } = state;
  if (!probe.ok) {
    return (
      <section className="current">
        {probe.reason === 'reload' ? (
          <p className="muted" style={{ margin: 0 }}>
            Reload this page so YapShelf can read it. Pages open before the extension was installed need one reload.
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
                  openLibrary(conversationHash(result.id));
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
      {result?.ok && !result.complete && (
        <div className="notice notice-warn" role="alert" data-testid="partial-warning">
          <strong>Some messages may be missing from this copy.</strong>
          <ul className="warning-list">
            {result.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      <ConversationPanel conversationId={toConversationId(probe.provider, probe.conversationId)} version={version} />
    </section>
  );
}
