import { useCallback, useEffect, useState } from 'react';
import { themeIcons } from '@yapshelf/workspace/theme-icons';
import { THEMES, THEME_LABELS, useTheme, type ThemeChoice } from '@yapshelf/workspace/theme';
import { browser } from 'wxt/browser';
import { getDb } from '@yapshelf/core/db';
import { conversationId as toConversationId, PROVIDER_LABELS } from '@yapshelf/core/schema';
import type { ProbeTabResponse, SaveTabResponse } from '../../core/protocol';
import { plural } from '../../ui/format';
import { PREF_KEYS, backupReminder, readPrefs, setInlineHighlighter, type BackupReminder } from '../../ui/prefs';
import { conversationHash, libraryHash, SETTINGS_HASH } from '../../ui/library-routes';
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
  const [query, setQuery] = useState('');
  const [theme, setTheme] = useTheme();
  const ThemeIcon = themeIcons[theme];
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [count, setCount] = useState<number | null>(null);
  const [reminder, setReminder] = useState<BackupReminder | null>(null);
  const [autoFile, setAutoFile] = useState(false);
  const [launcher, setLauncher] = useState(true);
  const [inline, setInline] = useState<boolean | null>(null);
  // Bumped after a save so the project and highlight panel reloads.
  const [version, setVersion] = useState(0);

  const refreshCount = useCallback(() => {
    void (async () => {
      try {
        const [n, prefs] = await Promise.all([getDb().conversations.count(), readPrefs(browser.storage.local)]);
        setCount(n);
        setLauncher(prefs.promptLauncher);
        setAutoFile((await browser.storage.local.get('ys.autoFile'))['ys.autoFile'] === true);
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

  const onClipSaved = (result: SaveTabResponse) => {
    if (state.phase === 'loading') return;
    setState({ phase: 'done', tabId: state.tabId, probe: state.probe, result });
    setVersion((v) => v + 1);
    refreshCount();
  };

  return (
    <main className="popup">
      <header>
        <span className="logo">
          <img width="27" height="27" src="/icon/32.png" alt="" />
          YapShelf
        </span>
        <span className="faint" data-testid="saved-count">
          {count === null ? '' : `${plural(count, 'chat')} saved`}
        </span>

        <label className="popup-theme" title={`Theme · ${THEME_LABELS[theme]}`}>
          <ThemeIcon aria-hidden="true" />
          <select aria-label="Theme" value={theme} onChange={(event) => setTheme(event.target.value as ThemeChoice)}>
            {THEMES.map((choice) => (
              <option key={choice} value={choice}>
                {THEME_LABELS[choice]}
              </option>
            ))}
          </select>
        </label>
      </header>
      <CurrentTab state={state} onSave={save} onClipSaved={onClipSaved} version={version} />

      <form
        className="popup-search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          openLibrary(libraryHash({ name: 'search', q: query.trim() }));
        }}
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="10" cy="10" r="7" />
          <path d="M15 15l6 6" />
        </svg>
        <input
          type="search"
          aria-label="Search saved chats"
          placeholder="Search saved chats"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="submit" aria-label="Search">
          ↵
        </button>
      </form>
      <footer>
        <div className="popup-destinations">
          <button type="button" className="btn" onClick={() => openLibrary(libraryHash({ name: 'conversations' }))}>
            Open library
          </button>
          <button type="button" className="btn" onClick={() => openLibrary(libraryHash({ name: 'projects' }))}>
            Projects
          </button>
          <button type="button" className="btn" onClick={() => openLibrary(libraryHash({ name: 'graph' }))}>
            3D graph
          </button>
        </div>
      </footer>
      {reminder && count !== null && <BackupBanner reminder={reminder} count={count} />}
      <details className="popup-options">
        <summary>Chat preferences</summary>
        {inline !== null && (
          <label className="faint popup-pref">
            <input
              type="checkbox"
              checked={autoFile}
              onChange={(e) => {
                const on = e.currentTarget.checked;
                setAutoFile(on);
                void browser.storage.local.set({ 'ys.autoFile': on }).catch(() => setAutoFile(!on));
              }}
            />
            Auto-file new chats when a project name matches
          </label>
        )}
        {inline !== null && (
          <label className="faint popup-pref">
            <input
              type="checkbox"
              checked={launcher}
              onChange={(e) => {
                const on = e.currentTarget.checked;
                setLauncher(on);
                void browser.storage.local.set({ [PREF_KEYS.promptLauncher]: on }).catch(() => setLauncher(!on));
              }}
            />
            Open saved prompts with / in an empty chat
          </label>
        )}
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
      </details>
      <div className="popup-shortcut faint">
        Save current chat{' '}
        <span>
          <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>S</kbd>
        </span>
      </div>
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
        Keep a copy outside this browser.
      </p>
      <span>
        <button type="button" className="btn btn-small" onClick={() => openLibrary(SETTINGS_HASH)} data-testid="backup-now">
          Back up now
        </button>
      </span>
    </section>
  );
}

/** Copies an outline of the page (structure only, no text) so a site change can be reported and fixed fast. */
function LayoutReportButton({ tabId }: { tabId: number }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async () => {
    const res = await askWorker({ type: 'ys:layout-report', tabId }).catch(() => ({ ok: false }) as const);
    if (!res.ok) return setStatus('failed');
    try {
      await navigator.clipboard.writeText(res.report);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  };
  return (
    <p className="muted" style={{ margin: '8px 0 0' }}>
      <button type="button" className="btn btn-quiet" onClick={() => void copy()} data-testid="layout-report">
        {status === 'copied'
          ? 'Copied. Paste it into a bug report.'
          : status === 'failed'
            ? 'Could not copy the report'
            : 'Copy page layout report'}
      </button>{' '}
      <span className="faint">Structure only: no conversation text.</span>
    </p>
  );
}

/** What to do when the chat could not be read: three ways that do not depend on the page's layout. */
function Alternatives({ tabId, onSaved }: { tabId: number; onSaved: (r: SaveTabResponse) => void }) {
  const [note, setNote] = useState<string>();
  const clip = async () => {
    const r = await askWorker({ type: 'ys:clip-tab', tabId }).catch(
      (): SaveTabResponse => ({ ok: false, error: 'Something went wrong. Try again.' }),
    );
    if (r.ok) onSaved(r);
    else setNote(r.error);
  };
  return (
    <div className="notice" data-testid="alternatives">
      <strong>Other ways to keep this chat</strong>
      <button className="btn" onClick={() => openLibrary('#/conversations?recovery=1')}>
        Open recovery inbox
      </button>
      <ul className="warning-list">
        <li>
          Select the text you want on the page, then{' '}
          <button type="button" className="btn btn-quiet" onClick={() => void clip()} data-testid="clip-instead">
            save the selection
          </button>
          .
        </li>
        <li>
          Or{' '}
          <button type="button" className="btn btn-quiet" onClick={() => openLibrary(SETTINGS_HASH)} data-testid="import-instead">
            import your data export
          </button>{' '}
          for a full copy.
        </li>
      </ul>
      {note && (
        <p role="status" style={{ margin: 0 }}>
          {note}
        </p>
      )}
      <LayoutReportButton tabId={tabId} />
    </div>
  );
}

function CurrentTab({
  state,
  onSave,
  onClipSaved,
  version,
}: {
  state: State;
  onSave: () => void;
  onClipSaved: (r: SaveTabResponse) => void;
  version: number;
}) {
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
              You can also{' '}
              <button className="popup-import" onClick={() => openLibrary(SETTINGS_HASH)}>
                import your chat history
              </button>
              .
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
              {result.review
                ? 'Changes need review. Your saved copy is unchanged.'
                : result.status === 'unchanged'
                  ? 'Already saved, nothing new.'
                  : `${result.status === 'added' ? 'Saved' : 'Updated'}: ${plural(result.messageCount, 'message')}.`}{' '}
              {result.receipt && (
                <p>
                  {result.receipt.links} Markdown links · {result.receipt.code} code blocks · {result.receipt.local} of{' '}
                  {result.receipt.total} images stored locally · {result.receipt.bytes.toLocaleString()} bytes
                </p>
              )}
              {result.review && (
                <button className="btn" onClick={() => openLibrary('#/conversations?recovery=1')}>
                  Review changes
                </button>
              )}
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
      {result && !result.ok && <Alternatives tabId={state.tabId} onSaved={onClipSaved} />}
      {result?.ok && !result.complete && (
        <div className="notice notice-warn" role="alert" data-testid="partial-warning">
          <strong>Some messages may be missing from this copy.</strong>
          <ul className="warning-list">
            {result.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <LayoutReportButton tabId={state.tabId} />
        </div>
      )}
      {result?.ok && result.imageNote && (
        <div className="notice" role="status" data-testid="image-note">
          {result.imageNote}
        </div>
      )}
      <ConversationPanel conversationId={toConversationId(probe.provider, probe.conversationId)} version={version} />
    </section>
  );
}
