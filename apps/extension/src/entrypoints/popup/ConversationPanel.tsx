import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import type { ConversationState, ProjectSummary } from '../../core/protocol';
import { plural } from '../../ui/format';
import { conversationHash } from '../../ui/library-routes';
import { openLibrary, tryWorker } from '../../ui/runtime';

type Loaded = { state: ConversationState; projects: ProjectSummary[] };

async function fetchPanel(conversationId: string): Promise<Loaded | string> {
  const [state, list] = await Promise.all([
    tryWorker({ type: 'ys:conversation-state', conversationId }),
    tryWorker({ type: 'ys:projects-list' }),
  ]);
  if (!state.ok) return state.error;
  if (!list.ok) return list.error;
  return { state, projects: list.projects };
}

/**
 * Projects and highlights for the conversation open in the tab: which projects it is in
 * (toggle chips, plus creating a project inline) and how many highlights it has.
 */
export function ConversationPanel({ conversationId, version }: { conversationId: string; version: number }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [newName, setNewName] = useState('');
  const inputId = useId();

  const apply = useCallback((result: Loaded | string) => {
    if (typeof result === 'string') return setError(result);
    setError(null);
    setData(result);
  }, []);
  const load = useCallback(async () => apply(await fetchPanel(conversationId)), [apply, conversationId]);

  useEffect(() => {
    let live = true;
    fetchPanel(conversationId).then(
      (result) => {
        if (live) apply(result);
      },
      () => {
        if (live) apply('YapShelf could not read your projects. Close and reopen this window.');
      },
    );
    return () => {
      live = false;
    };
  }, [apply, conversationId, version]);

  if (error) return <p className="notice notice-error">{error}</p>;
  if (!data) return <p className="faint">Loading projects…</p>;
  const { state, projects } = data;

  if (!state.saved) {
    return (
      <p className="faint" style={{ margin: 0 }} data-testid="not-saved-hint">
        Save this chat to add it to projects. Select text on the page to highlight it; that saves the chat too.
      </p>
    );
  }

  const inProject = new Set(state.projectIds);

  const toggle = async (project: ProjectSummary) => {
    setBusy(true);
    setError(null);
    const on = inProject.has(project.id);
    const r = await tryWorker({ type: on ? 'ys:project-unassign' : 'ys:project-assign', projectId: project.id, conversationIds: [conversationId] });
    if (!r.ok) setError(r.error);
    await load();
    setBusy(false);
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    setError(null);
    const created = await tryWorker({ type: 'ys:project-create', name });
    if (created.ok) {
      const assigned = await tryWorker({ type: 'ys:project-assign', projectId: created.project.id, conversationIds: [conversationId] });
      if (!assigned.ok) setError(assigned.error);
      setNewName('');
    } else {
      setError(created.error);
    }
    await load();
    setBusy(false);
  };

  return (
    <div className="stack" data-testid="conversation-panel">
      <div className="stack-tight">
        <h2 className="section-label" id={`${inputId}-label`}>
          Projects
        </h2>
        {projects.length > 0 ? (
          <ul className="chips" aria-labelledby={`${inputId}-label`}>
            {projects.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={inProject.has(p.id)}
                  disabled={busy}
                  onClick={() => void toggle(p)}
                  data-testid="project-chip"
                >
                  {inProject.has(p.id) && <span aria-hidden="true">✓ </span>}
                  {p.name}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="faint" style={{ margin: 0 }}>
            No projects yet. Name one to group related chats.
          </p>
        )}
        <form className="inline-form" onSubmit={(e) => void create(e)}>
          <label htmlFor={inputId} className="visually-hidden">
            New project name
          </label>
          <input
            id={inputId}
            type="text"
            placeholder="New project…"
            maxLength={120}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            data-testid="new-project-input"
          />
          <button type="submit" className="btn btn-small" disabled={busy || !newName.trim()} data-testid="new-project-add">
            Add
          </button>
        </form>
      </div>
      <p className="faint" style={{ margin: 0 }} data-testid="highlight-count">
        {state.highlightCount === 0 ? (
          'No highlights yet. Select text in a message, then choose Highlight or right-click.'
        ) : (
          <>
            {plural(state.highlightCount, 'highlight')} in this chat.{' '}
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                openLibrary(conversationHash(conversationId));
              }}
            >
              See them
            </a>
          </>
        )}
      </p>
    </div>
  );
}
