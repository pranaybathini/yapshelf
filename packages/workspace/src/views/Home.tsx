import { Badge, Button, EmptyState, PageHeader } from '@yapshelf/ui';
import { BookOpen, Check, X } from 'lucide-react';
import { useMemo } from 'react';
import { useActions, useLibrary, useView } from '../context';
import { ProjectDot, ProviderAvatar, Section, TypeBadge } from '../components/common';
import { SyncStatusLine } from '../components/SyncStatus';
import { formatNumber, plural, relativeTime } from '../format';
import { href } from '../router';

export function HomeView() {
  const library = useLibrary();
  const view = useView();
  const actions = useActions();
  const recent = library.conversations.slice(0, 6);
  const suggested = useMemo(() => library.items.filter((i) => i.review === 'suggested'), [library.items]);
  const open = useMemo(
    () =>
      library.items.filter(
        (i) => (i.type === 'question' || i.type === 'task') && i.status === 'open' && i.review === 'approved' && !i.supersededBy,
      ),
    [library.items],
  );
  const projects = library.projects.filter((p) => !p.archivedAt);

  if (!library.conversations.length && !library.projects.length && !library.items.length) {
    return (
      <div className="ys-page">
        <PageHeader eyebrow="YapShelf" title="Your shelf is empty" />
        <EmptyState
          icon={<BookOpen />}
          title="Save your first conversation"
          description="Use the YapShelf button on ChatGPT or Claude, or import the export file those sites send you. Everything stays in this browser."
          action={
            <a className="ys-button ys-button--primary ys-button--md" href={href({ name: 'settings' })}>
              Import an export
            </a>
          }
        />
      </div>
    );
  }

  return (
    <div className="ys-page">
      <PageHeader
        eyebrow="Home"
        title="Your shelf"
        description={`${plural(library.conversations.length, 'conversation')}, ${plural(projects.length, 'project')} and ${plural(
          library.items.filter((i) => i.review === 'approved').length,
          'saved item',
        )}.`}
      />
      <div className="ys-home">
        <div className="ys-home__main">
          <Section title="Recent conversations" actions={<a href={href({ name: 'conversations' })}>All conversations</a>}>
            <ul className="ys-list">
              {recent.map((c) => (
                <li key={c.id}>
                  <a className="ys-list__row" href={href({ name: 'conversations', id: c.id })}>
                    <ProviderAvatar provider={c.provider} />
                    <span className="ys-list__title">{c.title}</span>
                    <span className="ys-list__meta">{relativeTime(c.updatedAt ?? c.savedAt)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </Section>

          <Section
            title="Waiting for review"
            actions={suggested.length ? <a href={href({ name: 'knowledge', queue: true })}>Review all {formatNumber(suggested.length)}</a> : undefined}
          >
            {suggested.length ? (
              <ul className="ys-list">
                {suggested.slice(0, 5).map((item) => (
                  <li key={item.id} className="ys-list__row ys-list__row--static">
                    <TypeBadge item={item} />
                    <a className="ys-list__title" href={href({ name: 'knowledge', id: item.id })}>
                      {item.title}
                    </a>
                    <span className="ys-row-actions">
                      <Button size="sm" variant="ghost" icon={<Check />} onClick={() => void actions.review([item.id], 'approved').catch(() => undefined)}>
                        Approve
                      </Button>
                      <Button size="sm" variant="ghost" icon={<X />} onClick={() => void actions.review([item.id], 'rejected').catch(() => undefined)}>
                        Reject
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ys-muted">Nothing to review. Items that AI clients or extraction suggest appear here before they join your knowledge.</p>
            )}
          </Section>

          <Section title="Open questions and tasks">
            {open.length ? (
              <ul className="ys-list">
                {open.slice(0, 8).map((item) => (
                  <li key={item.id} className="ys-list__row ys-list__row--static">
                    <TypeBadge item={item} />
                    <a className="ys-list__title" href={href({ name: 'knowledge', id: item.id })}>
                      {item.title}
                    </a>
                    <Button size="sm" variant="ghost" icon={<Check />} onClick={() => void actions.setStatus(item, 'done').catch(() => undefined)}>
                      Done
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ys-muted">No open questions or tasks.</p>
            )}
          </Section>
        </div>

        <aside className="ys-home__side" aria-label="Overview">
          <Section title="Projects" actions={<a href={href({ name: 'projects' })}>All projects</a>}>
            {projects.length ? (
              <ul className="ys-list ys-list--compact">
                {projects.slice(0, 8).map((p) => (
                  <li key={p.id}>
                    <a className="ys-list__row" href={href({ name: 'project', id: p.id, tab: 'overview' })}>
                      <ProjectDot color={p.color} />
                      <span className="ys-list__title">{p.name}</span>
                      <Badge>{formatNumber(view.conversationIdsFor(p.id).length)}</Badge>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ys-muted">
                No projects yet. <a href={href({ name: 'projects' })}>Create one</a> to group conversations and decisions.
              </p>
            )}
          </Section>

          <Section title="Backup and sync">
            <SyncStatusLine />
          </Section>

          <Section title="Recent activity">
            {library.activity.length ? (
              <ol className="ys-activity">
                {library.activity.slice(0, 12).map((a) => (
                  <li key={a.id}>
                    <span className="ys-activity__text">
                      {a.summary}
                      {a.actor === 'mcp' ? <span className="ys-muted"> (via MCP)</span> : null}
                    </span>
                    <time className="ys-activity__time" dateTime={new Date(a.at).toISOString()}>
                      {relativeTime(a.at)}
                    </time>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="ys-muted">Nothing yet.</p>
            )}
          </Section>
        </aside>
      </div>
    </div>
  );
}
