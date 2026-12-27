import { SITE } from '../site/config';
import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import type { WorkspaceBackend } from '@yapshelf/workspace/backend';
import { AppBar } from './AppShell';
import { DEMO_CONVERSATIONS, DEMO_PROJECTS } from './demo-data';
import { hasDemoData, removeDemoLibrary, seedDemoLibrary } from './demo';
import { describeOutcome, importFile, STAGE_LABELS, type ImportProgress } from './importer';
import { createWebBackend, type WebBackend } from './web-backend';

// The workspace is its own chunk, loaded only on /app once there is a library to show.
const WorkspaceApp = lazy(() => import('@yapshelf/workspace').then((m) => ({ default: m.WorkspaceApp })));

type View =
  | { name: 'loading' }
  | { name: 'unavailable'; message: string }
  | { name: 'welcome' }
  | { name: 'workspace' };

type Task = { kind: 'import'; progress: ImportProgress } | { kind: 'demo' } | { kind: 'removing' };

interface LibraryState {
  empty: boolean;
  hasDemo: boolean;
  error?: string;
}

/** Notes, diagrams and projects are a library too, without a single chat. */
async function isEmpty(repo: WorkspaceBackend['repo']): Promise<boolean> {
  if (await repo.count()) return false;
  const [items, sketches, projects] = await Promise.all([repo.listItems(), repo.listSketches(), repo.listProjects({ includeArchived: true })]);
  return !items.length && !sketches.length && !projects.length;
}

async function readLibraryState(backend: WorkspaceBackend): Promise<LibraryState> {
  try {
    const [empty, hasDemo] = await Promise.all([isEmpty(backend.repo), hasDemoData(backend.repo)]);
    return { empty, hasDemo };
  } catch (error) {
    return { empty: true, hasDemo: false, error: storageError(error) };
  }
}

function storageError(error: unknown): string {
  const detail = error instanceof Error && error.message ? ` (${error.message})` : '';
  return `This browser would not let the workspace store data${detail}. Private windows and some privacy settings block it. Try a normal window or install the extension.`;
}

/**
 * The web workspace host. The library lives in this browser's IndexedDB (database
 * `yapshelf-web`), separate from the extension. First run offers three ways in: open an
 * export or backup, try demo data, or install the extension.
 */
export default function AppRoute({ backendFactory = createWebBackend }: { backendFactory?: () => WebBackend }) {
  const [backend] = useState(backendFactory);
  const [view, setView] = useState<View>({ name: 'loading' });
  const [task, setTask] = useState<Task | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [demo, setDemo] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const fileInputId = useId();

  const apply = useCallback((state: LibraryState) => {
    if (state.error) {
      setView({ name: 'unavailable', message: state.error });
      return;
    }
    setDemo(state.hasDemo);
    // Once showing, the workspace follows the library live by itself (also when it is emptied
    // from its own settings); this only decides between it and the first-run choices.
    setView(state.empty ? { name: 'welcome' } : { name: 'workspace' });
  }, []);

  const refresh = useCallback(async () => apply(await readLibraryState(backend)), [apply, backend]);

  useEffect(() => {
    let cancelled = false;
    void readLibraryState(backend).then((state) => {
      // An address of a page inside the workspace opens that page, with or without a library.
      if (!cancelled) apply(/^#\/\w/.test(location.hash) ? { ...state, empty: false } : state);
    });
    return () => {
      cancelled = true;
    };
  }, [apply, backend]);

  useEffect(() => {
    document.title = 'Workspace · YapShelf';
  }, []);

  // Keeps a connected MCP folder in step while the workspace is open. Never prompts.
  useEffect(() => backend.folderSync?.start(), [backend]);

  const busy = task !== null;

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setMessage(null);
    setTask({ kind: 'import', progress: { stage: 'reading' } });
    try {
      const outcome = await importFile(backend.repo, file, (progress) => setTask({ kind: 'import', progress }));
      setMessage({ tone: 'ok', text: describeOutcome(outcome) });
      await refresh();
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'The file could not be imported.' });
    } finally {
      setTask(null);
    }
  };

  const loadDemo = async () => {
    setMessage(null);
    setTask({ kind: 'demo' });
    try {
      await seedDemoLibrary(backend.repo);
      await refresh();
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'The demo data could not be loaded.' });
    } finally {
      setTask(null);
    }
  };

  const removeDemo = async () => {
    setMessage(null);
    setTask({ kind: 'removing' });
    try {
      await removeDemoLibrary(backend.repo);
      setMessage({ tone: 'ok', text: 'Demo data removed. Anything you imported yourself is still here.' });
      await refresh();
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'The demo data could not be removed.' });
    } finally {
      setTask(null);
    }
  };

  const chooseFile = () => fileInput.current?.click();

  const status = (
    <div className="app-status" aria-live="polite">
      {task && <TaskStatus task={task} />}
      {message && (
        <p className={message.tone === 'error' ? 'app-error' : 'app-ok'} role={message.tone === 'error' ? 'alert' : undefined}>
          {message.text}
        </p>
      )}
    </div>
  );

  const input = (
    <input
      ref={fileInput}
      id={fileInputId}
      className="visually-hidden"
      type="file"
      accept=".zip,.json,.jsonl,.md,.markdown,.txt,application/zip,application/json,text/markdown,text/plain"
      onChange={onFile}
      tabIndex={-1}
      aria-label="Choose an export or backup file"
    />
  );

  if (view.name === 'workspace') {
    // The workspace brings its own landmarks (navigation and main) and page headings.
    return (
      <div className="app app--workspace">
        <AppBar>
          <button type="button" className="button button--small" onClick={chooseFile} disabled={busy}>
            Import a file
          </button>
          <a className="button button--small button--quiet" href="/">
            Back to the site
          </a>
        </AppBar>
        {input}
        <div className="app-strip">
          {status}
          {demo && (
            <div className="demo-banner" role="region" aria-label="Demo data">
              <p>
                <strong>You are looking at demo data.</strong> Change what you like: it is only in this browser. Try the{' '}
                <a href="#/graph">graph</a>, the <a href="#/notes">notes</a> and the <a href="#/diagrams">diagrams</a>.
              </p>
              <button type="button" className="button button--small" onClick={removeDemo} disabled={busy}>
                Remove demo data
              </button>
            </div>
          )}
        </div>
        <Suspense
          fallback={
            <main id="main" className="app-main">
              <p className="app-loading" role="status">
                Loading the workspace…
              </p>
            </main>
          }
        >
          <WorkspaceApp backend={backend} />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="app">
      <AppBar>
        <a className="button button--small button--quiet" href="/">
          Back to the site
        </a>
      </AppBar>
      {input}

      <main id="main" className="app-main" tabIndex={-1}>
        <h1 className="visually-hidden">YapShelf web workspace</h1>

        {status}

        {view.name === 'loading' && (
          <p className="app-loading" role="status">
            Opening your library…
          </p>
        )}

        {view.name === 'unavailable' && (
          <p className="app-error" role="alert">
            {view.message}
          </p>
        )}

        {view.name === 'welcome' && <Welcome busy={busy} onImport={chooseFile} onDemo={loadDemo} onEmpty={() => setView({ name: 'workspace' })} />}
      </main>
    </div>
  );
}

function TaskStatus({ task }: { task: Task }) {
  if (task.kind === 'demo') return <p className="app-loading">Adding demo data…</p>;
  if (task.kind === 'removing') return <p className="app-loading">Removing demo data…</p>;
  const { stage, done, total } = task.progress;
  const determinate = stage === 'saving' && total !== undefined && total > 0;
  return (
    <div className="import-progress">
      <p>
        {STAGE_LABELS[stage]}
        {determinate ? ` (${done ?? 0} of ${total})` : '…'}
      </p>
      {determinate ? (
        <progress max={total} value={done ?? 0} aria-label={STAGE_LABELS[stage]} />
      ) : (
        <progress aria-label={STAGE_LABELS[stage]} />
      )}
    </div>
  );
}

function Welcome({ busy, onImport, onDemo, onEmpty }: { busy: boolean; onImport: () => void; onDemo: () => void; onEmpty: () => void }) {
  return (
    <section className="welcome" aria-labelledby="welcome-title">
      <h2 id="welcome-title" className="welcome__title">
        Start your shelf
      </h2>
      <p className="welcome__lede">
        This workspace keeps its library in this browser only. Nothing you open here is uploaded. It is separate from the extension’s
        library.
      </p>
      <ul className="choices">
        <li className="choice">
          <h3>Open an export or backup</h3>
          <p>
            A ChatGPT or Claude data export (.zip or conversations.json) or a YapShelf backup. It is read here, in your browser.
          </p>
          <button type="button" className="button button--primary" onClick={onImport} disabled={busy}>
            Choose a file
          </button>
        </li>
        <li className="choice">
          <h3>Try with demo data</h3>
          <p>
            {DEMO_CONVERSATIONS.length} sample conversations in {DEMO_PROJECTS.length} projects, with highlights and a decision that was
            replaced. Remove it in one click.
          </p>
          <button type="button" className="button" onClick={onDemo} disabled={busy}>
            Load demo data
          </button>
        </li>
        <li className="choice">
          <h3>Install the extension</h3>
          <p>Save conversations straight from ChatGPT, Claude, Gemini and others as you go and connect your AI client through MCP.</p>
          <a className="button" href={SITE.chromeWebStoreUrl}>
            Add to Chrome
          </a>
        </li>
      </ul>
      <p>
        No chats yet? Write a note or draw a diagram first.{' '}
        <button type="button" className="button button--small" onClick={onEmpty} disabled={busy}>
          Open an empty shelf
        </button>
      </p>
      <p className="muted">
        Where to get an export: in ChatGPT, Settings, Data controls, Export data. In Claude, Settings, Privacy, Export data.
      </p>
    </section>
  );
}
