import { Badge, Button, EmptyState, PageHeader } from '@yapshelf/ui';
import { FolderKanban, Plus } from 'lucide-react';
import { useState } from 'react';
import { ProjectDot } from '../components/common';
import { ProjectFormDialog } from '../components/ProjectDialogs';
import { useLibrary, useView } from '../context';
import { plural, relativeTime } from '../format';
import { href, navigate } from '../router';

export function ProjectsView() {
  const library = useLibrary();
  const view = useView();
  const [archived, setArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const active = library.projects.filter((p) => !p.archivedAt);
  const old = library.projects.filter((p) => p.archivedAt);
  const list = archived ? old : active;

  return (
    <div className="ys-page">
      <PageHeader
        eyebrow="Projects"
        title="Projects"
        description="Group conversations, decisions and notes around the work they belong to."
        actions={
          <Button variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
            New project
          </Button>
        }
      />
      <nav className="ys-segmented" aria-label="Project lists">
        <a
          href={href({ name: 'projects' })}
          aria-current={!archived ? 'page' : undefined}
          onClick={(e) => {
            e.preventDefault();
            setArchived(false);
          }}
        >
          Active <Badge>{active.length}</Badge>
        </a>
        <a
          href={href({ name: 'projects' })}
          aria-current={archived ? 'page' : undefined}
          onClick={(e) => {
            e.preventDefault();
            setArchived(true);
          }}
        >
          Archived <Badge>{old.length}</Badge>
        </a>
      </nav>
      {list.length ? (
        <ul className="ys-project-list">
          {list.map((p) => {
            const items = view.itemsFor(p.id).filter((i) => i.review === 'approved' && !i.supersededBy).length;
            return (
              <li key={p.id}>
                <a className="ys-project-row" href={href({ name: 'project', id: p.id, tab: 'overview' })}>
                  <ProjectDot color={p.color} />
                  <span className="ys-project-row__body">
                    <span className="ys-project-row__name">{p.name}</span>
                    {p.description ? <span className="ys-project-row__desc">{p.description}</span> : null}
                  </span>
                  <span className="ys-project-row__meta">
                    {plural(view.conversationIdsFor(p.id).length, 'conversation')} · {plural(items, 'item')} · updated {relativeTime(p.updatedAt)}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          icon={<FolderKanban />}
          title={archived ? 'No archived projects' : 'No projects yet'}
          description={archived ? 'Projects you archive keep everything and move here.' : 'A project collects the conversations, decisions and memory for one piece of work.'}
          action={
            archived ? undefined : (
              <Button variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
                New project
              </Button>
            )
          }
        />
      )}
      <ProjectFormDialog open={creating} onClose={() => setCreating(false)} onSaved={(p) => navigate({ name: 'project', id: p.id, tab: 'overview' })} />
    </div>
  );
}
