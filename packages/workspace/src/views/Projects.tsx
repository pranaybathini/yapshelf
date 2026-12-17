import {Organize} from '../components/Organize';
import { Badge, Button, EmptyState, PageHeader } from '@yapshelf/ui';
import { FolderKanban, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { projectRows } from '../data/project-tree';
import { ProjectDot } from '../components/common';
import { ProjectFormDialog } from '../components/ProjectDialogs';
import { useLibrary, useView } from '../context';
import { plural, relativeTime } from '../format';
import { href, navigate } from '../router';

export function ProjectsView() {
  const library = useLibrary();
  const view = useView();
  const [archived, setArchived] = useState(false);
  const [organizing,setOrganizing]=useState(false);
  const [creating, setCreating] = useState(false);
  const active = library.projects.filter((p) => !p.archivedAt);
  const old = library.projects.filter((p) => p.archivedAt);
  const rows = useMemo(() => projectRows(archived ? old : active), [archived, old, active]);

  return (
    <div className="ys-page">
      <PageHeader
        eyebrow="Projects"
        title="Projects"
        description="Group conversations, decisions and notes around the work they belong to."
        actions={
          <div className="ys-button-row"><Button onClick={()=>setOrganizing(true)}>Auto-organize</Button>
          <Button variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
            New project
          </Button></div>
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
      {rows.length ? (
        <ul className="ys-project-list">
          {rows.map(({ project: p, depth, children }) => {
            const items = view.itemsFor(p.id).filter((i) => i.review === 'approved' && !i.supersededBy).length;
            return (
              <li key={p.id} style={{ paddingInlineStart: `${depth * 22}px` }} data-depth={depth}>
                <a className="ys-project-row" href={href({ name: 'project', id: p.id, tab: 'overview' })}>
                  <ProjectDot color={p.color} />
                  <span className="ys-project-row__body">
                    <span className="ys-project-row__name">{p.name}{children ? <span className="ys-project-row__kids"> · {plural(children, 'sub-project')}</span> : null}</span>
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
      {organizing&&<Organize close={()=>setOrganizing(false)}/>}
      <ProjectFormDialog open={creating} onClose={() => setCreating(false)} onSaved={(p) => navigate({ name: 'project', id: p.id, tab: 'overview' })} />
    </div>
  );
}
