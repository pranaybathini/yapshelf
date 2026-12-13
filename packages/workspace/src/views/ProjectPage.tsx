import { Badge, Button, EmptyState, IconButton, Menu, PageHeader, Tabs } from '@yapshelf/ui';
import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ProjectDot } from '../components/common';
import { DeleteProjectDialog, ProjectFormDialog } from '../components/ProjectDialogs';
import { useActions, useLibrary, useView } from '../context';
import { currentDecisions } from '../data/decisions';
import { formatDate } from '../format';
import { href, navigate, type ProjectTab } from '../router';
import { ContextTab } from './project/ContextTab';
import { ConversationsTab } from './project/ConversationsTab';
import { DecisionsTab } from './project/DecisionsTab';
import { KnowledgeTab } from './project/KnowledgeTab';
import { MemoryTab } from './project/MemoryTab';
import { OverviewTab } from './project/OverviewTab';

export function ProjectPage({ id, tab }: { id: string; tab: ProjectTab }) {
  const library = useLibrary();
  const view = useView();
  const actions = useActions();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const project = library.projects.find((p) => p.id === id);

  if (!project) {
    return (
      <div className="ys-page">
        <EmptyState title="Project not found" description="It may have been deleted." action={<a href={href({ name: 'projects' })}>All projects</a>} />
      </div>
    );
  }

  const items = view.itemsFor(project.id).filter((i) => i.review !== 'rejected');
  const conversations = view.conversationIdsFor(project.id);
  const decisions = currentDecisions(items);
  const ignore = () => undefined;

  const panel = {
    overview: <OverviewTab project={project} />,
    conversations: <ConversationsTab project={project} />,
    knowledge: <KnowledgeTab project={project} />,
    decisions: <DecisionsTab project={project} />,
    memory: <MemoryTab key={project.id} project={project} />,
    context: <ContextTab project={project} />,
  }[tab];

  return (
    <div className="ys-page">
      <PageHeader
        eyebrow={
          <span className="ys-inline">
            <ProjectDot color={project.color} /> Project {project.archivedAt ? <Badge>Archived {formatDate(project.archivedAt)}</Badge> : null}
          </span>
        }
        title={project.name}
        description={project.description}
        actions={
          <>
            <Button icon={<Pencil />} onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Menu
              label="Project actions"
              placement="bottom-end"
              items={[
                project.archivedAt
                  ? { id: 'restore', label: 'Restore', icon: <ArchiveRestore />, onSelect: () => void actions.setArchived(project.id, false).catch(ignore) }
                  : { id: 'archive', label: 'Archive', icon: <Archive />, onSelect: () => void actions.setArchived(project.id, true).catch(ignore) },
                { id: 'delete', label: 'Delete…', icon: <Trash2 />, danger: true, separatorBefore: true, onSelect: () => setDeleting(true) },
              ]}
              renderTrigger={(props) => <IconButton {...props} variant="secondary" label="More project actions" icon={<MoreHorizontal />} />}
            />
          </>
        }
      />
      <Tabs
        label="Project sections"
        value={tab}
        onChange={(t) => navigate({ name: 'project', id: project.id, tab: t as ProjectTab }, { replace: true })}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'conversations', label: 'Conversations', meta: conversations.length },
          { id: 'knowledge', label: 'Knowledge', meta: items.length },
          { id: 'decisions', label: 'Decisions', meta: decisions.length },
          { id: 'memory', label: 'Memory' },
          { id: 'context', label: 'Context' },
        ]}
      >
        {panel}
      </Tabs>
      <ProjectFormDialog open={editing} onClose={() => setEditing(false)} project={project} />
      <DeleteProjectDialog project={project} open={deleting} onClose={() => setDeleting(false)} onDeleted={() => navigate({ name: 'projects' })} />
    </div>
  );
}
