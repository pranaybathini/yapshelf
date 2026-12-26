import { useCallback, useEffect, useState } from 'react';
import { themeIcons } from '@yapshelf/workspace/theme-icons';
import { THEMES, THEME_LABELS, useTheme, type ThemeChoice } from '@yapshelf/workspace/theme';
import { browser } from 'wxt/browser';
import { getDb } from '@yapshelf/core/db';
import { HELP_LINKS } from '@yapshelf/core/hosts';
import { conversationId as toConversationId, PROVIDER_LABELS } from '@yapshelf/core/schema';
import type { ConversationState, ProbeTabResponse, SaveTabResponse } from '../../core/protocol';
import { plural } from '../../ui/format';
import { PREF_KEYS, backupReminder, readPrefs, readReplaceIncoming, setInlineHighlighter, type BackupReminder } from '../../ui/prefs';
import { conversationHash, libraryHash, SETTINGS_HASH } from '../../ui/library-routes';
import { askWorker, openLibrary, tryWorker } from '../../ui/runtime';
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
  const [autoSave,setAutoSave] = useState(false);
  const [replaceIncoming, setReplaceIncoming] = useState(false);
  const [preferenceError, setPreferenceError] = useState(false);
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
        setAutoSave((await browser.storage.local.get('ys.autoSave'))['ys.autoSave'] === true);
        setReplaceIncoming(await readReplaceIncoming(browser.storage.local));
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
          <select className="ys-select__control" aria-label="Theme" value={theme} onChange={(event) => setTheme(event.target.value as ThemeChoice)}>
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
            Graph
          </button>
        </div>
      </footer>
      {reminder && count !== null && <BackupBanner reminder={reminder} count={count} />}
      <details className="popup-options">
        <summary>Chat preferences</summary>
        {inline !== null && (
          <label className="popup-pref">
            <input type="checkbox" checked={replaceIncoming} aria-describedby="replace-note"
              onChange={(event) => {
                const on = event.currentTarget.checked;
                setReplaceIncoming(on);
                setPreferenceError(false);
                void browser.storage.local.set({ 'ys.replaceIncoming': on }).catch(() => {
                  setReplaceIncoming(!on);
                  setPreferenceError(true);
                });
              }}
            />
            <span>Always replace with incoming copy
              <span className="faint pref-note" id="replace-note">
                Off: saving a chat again adds the new messages and keeps the saved ones. On: your saved copy becomes exactly what the page shows and messages missing from the page are removed without review.
              </span>
            </span>
          </label>
        )}
        {preferenceError && <p role="alert">Couldn’t save this preference. Try again.</p>}
        {inline !== null && <label className="faint popup-pref">
          <input type="checkbox" checked={autoSave} onChange={event => {
            const on = event.currentTarget.checked;
            setAutoSave(on);
            void browser.storage.local.set({'ys.autoSave':on}).catch(() => setAutoSave(!on));
          }}/>
          Automatically save visible chats a few seconds after a reply finishes, with their pictures.
          New messages are added and saved ones are kept.
        </label>}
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
      <SaveShortcut />
      <ul className="popup-links" aria-label="YapShelf on the web">
        {HELP_LINKS.map((link) => (
          <li key={link.name}>
            <a href={link.url} target="_blank" rel="noreferrer">
              {link.name}
            </a>
          </li>
        ))}
      </ul>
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
      <span className="faint pref-note">Excludes chat text.</span>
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
  const open = state.phase !== 'loading' && state.probe.ok && state.probe.conversationId ? toConversationId(state.probe.provider, state.probe.conversationId) : undefined;
  const saved = useSavedState(open, version);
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
            <p style={{ margin: 0 }}>Open a saved conversation on a supported chat site.</p>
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
        {state.phase === 'saving' ? 'Saving…' : result?.ok || saved ? 'Save again' : 'Save this chat'}
      </button>
      {!result && saved && (
        <div className="notice save-feedback notice-ok" role="status" data-testid="saved-state">
          <strong>Saved in YapShelf</strong>
          <span>
            {plural(saved.messageCount, 'message')}
            {saved.savedAt ? `, saved ${new Date(saved.savedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}` : ''}.
          </span>
          {saved.missingPictures > 0 && <span>{plural(saved.missingPictures, 'picture')} not stored on this device yet.</span>}
          <div className="save-actions">
            <button className="btn btn-quiet" onClick={() => openLibrary(conversationHash(open!))}>
              View saved chat
            </button>
          </div>
          {saved.missingPictures > 0 && <ImageRetry onSave={onSave} />}
        </div>
      )}
      {result && (
        <div className={`notice save-feedback ${!result.ok ? 'notice-error' : result.review ? '' : 'notice-ok'}`} role="status" data-testid="save-result">
          {result.ok ? (
            <>
              {result.review
                ? <><strong>Changes need review</strong><span>Your saved chat hasn’t changed.</span></>
                : result.status === 'unchanged'
                  ? 'Already saved. No changes found.'
                  : `${result.status === 'added' ? 'Saved' : 'Updated'}: ${plural(result.messageCount, 'message')}.`}{' '}
              {result.receipt && result.receipt.total > 0 && (
                <span>{result.receipt.local} of {result.receipt.total} images stored locally</span>
              )}
              <div className="save-actions">
                {result.review && (
                  <button className="btn" onClick={() => openLibrary('#/conversations?recovery=1')}>
                    Review changes
                  </button>
                )}
                <button className="btn btn-quiet" onClick={() => openLibrary(conversationHash(result.id))}>
                  View saved chat
                </button>
              </div>
            </>
          ) : (
            result.error
          )}
        </div>
      )}
      {result && !result.ok && <Alternatives tabId={state.tabId} onSaved={onClipSaved} />}
      {result?.ok && !result.complete && (
        <div className="notice notice-warn" role="alert" data-testid="partial-warning">
          <strong>This capture may be incomplete.</strong>
          <ul className="warning-list">
            {result.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <details className="capture-help">
            <summary>Report a capture issue</summary>
            <LayoutReportButton tabId={state.tabId} />
          </details>
        </div>
      )}
      {result?.ok && result.imageNote && (
        <div className="notice" role="status" data-testid="image-note">
          {result.imageNote}
          {result.requestImageRetry && <ImageRetry onSave={onSave} />}
        </div>
      )}
      <ConversationPanel conversationId={toConversationId(probe.provider, probe.conversationId)} version={version} />
    </section>
  );
}

/** What is stored for the open chat, so one saved earlier (with the shortcut, say) does not look unsaved. */
function useSavedState(id: string | undefined, version: number): ConversationState | null {
  const [loaded, setLoaded] = useState<{ id: string; state: ConversationState } | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    tryWorker({ type: 'ys:conversation-state', conversationId: id }).then(
      (state) => {
        if (live && state.ok) setLoaded({ id, state });
      },
      // The panel below reports a library that cannot be read.
      () => {},
    );
    return () => {
      live = false;
    };
  }, [id, version]);
  return loaded && loaded.id === id && loaded.state.saved ? loaded.state : null;
}

function ImageRetry({ onSave }: { onSave: () => void }) {
  const [denied, setDenied] = useState(false);
  async function retry() {
    const granted = await browser.permissions.request({ origins: ['https://images.openai.com/*'] }).catch(() => false);
    if (granted) onSave();
    else setDenied(true);
  }
  return (
    <div>
      <p>Allow access to images.openai.com to retry missing pictures when you save ChatGPT chats.</p>
      <button className="btn" onClick={() => void retry()}>Allow access and save again</button>
      {denied && <p role="alert">Access wasn’t granted. Your saved copy is unchanged.</p>}
    </div>
  );
}

function SaveShortcut() {
  const [shortcut, setShortcut] = useState<string>();
  const [error, setError] = useState(false);
  const firefox = browser.runtime.getURL('/').startsWith('moz-extension:');
  useEffect(() => {
    const refresh = () => void browser.commands.getAll().then(
      commands => setShortcut(commands.find(command => command.name === 'save-conversation')?.shortcut ?? ''),
      () => setError(true),
    );
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);
  return (
    <div className="popup-shortcut faint">
      <span>Save current chat</span>
      {shortcut && <kbd>{shortcut}</kbd>}
      {firefox || error ? (
        <span>{firefox ? 'Manage shortcuts in Add-ons' : 'Check browser shortcuts'}</span>
      ) : (
        <button className="btn btn-quiet" onClick={() => {
          void browser.tabs.create({ url: 'chrome://extensions/shortcuts' }).catch(() => setError(true));
        }}>
          {shortcut ? 'Change shortcut' : 'Set shortcut'}
        </button>
      )}
    </div>
  );
}
