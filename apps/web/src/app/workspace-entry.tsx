import { useEffect, useState } from 'react';
import type { ConversationSummary } from '@yapshelf/core/db';
import { summarize } from '@yapshelf/core/db';
import { PROVIDER_LABELS } from '@yapshelf/core/schema';
import type { WorkspaceBackend } from '@yapshelf/workspace/backend';

/**
 * Placeholder for the shared workspace UI (`WorkspaceApp` from `@yapshelf/workspace`), which
 * replaces this file at integration. Until then it shows an honest, read-only list of what
 * is in the library. Keep the export signature.
 */

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; conversations: ConversationSummary[]; projects: number; items: number };

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export default function WorkspaceEntry({ backend }: { backend: WorkspaceBackend }) {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    Promise.all([backend.repo.all(), backend.repo.listProjects(), backend.repo.listItems()])
      .then(([conversations, projects, items]) => {
        if (cancelled) return;
        const list = conversations.map(summarize).sort((a, b) => (b.updatedAt ?? b.savedAt) - (a.updatedAt ?? a.savedAt));
        setState({ status: 'ready', conversations: list, projects: projects.length, items: items.length });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: 'error', message: error instanceof Error ? error.message : 'The library could not be read.' });
      });
    return () => {
      cancelled = true;
    };
  }, [backend]);

  if (state.status === 'loading') {
    return (
      <p className="app-loading" role="status">
        Reading your library…
      </p>
    );
  }
  if (state.status === 'error') {
    return (
      <p className="app-error" role="alert">
        {state.message}
      </p>
    );
  }

  const { conversations, projects, items } = state;
  return (
    <section className="ws-entry" aria-labelledby="ws-entry-title">
      <div className="ws-entry__head">
        <h2 id="ws-entry-title">Conversations</h2>
        <p className="muted">
          {conversations.length} conversations · {projects} projects · {items} knowledge items
        </p>
      </div>
      <p className="app-note">Full workspace loads here: projects, highlights, knowledge and search. This preview lists your conversations only.</p>
      {conversations.length === 0 ? (
        <p className="muted">No conversations yet.</p>
      ) : (
        <ul className="conv-list">
          {conversations.map((c) => (
            <li key={c.id} className="conv-list__row">
              <span className="conv-list__title">{c.title}</span>
              <span className="conv-list__meta">
                <span className={`provider provider--${c.provider}`}>{PROVIDER_LABELS[c.provider]}</span>
                <span>{c.messageCount} messages</span>
                <time dateTime={new Date(c.updatedAt ?? c.savedAt).toISOString()}>{dateFormat.format(c.updatedAt ?? c.savedAt)}</time>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
