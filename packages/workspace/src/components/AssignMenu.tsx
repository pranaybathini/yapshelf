import { Button, Menu } from '@yapshelf/ui';
import { FolderPlus } from 'lucide-react';
import { useState } from 'react';
import { useActions, useLibrary, useView } from '../context';
import { ProjectFormDialog } from './ProjectDialogs';

/** "Projects" menu for one conversation: tick to add, untick to remove, or create a new one. */
export function AssignMenu({ conversationId }: { conversationId: string }) {
  const library = useLibrary();
  const view = useView();
  const actions = useActions();
  const [creating, setCreating] = useState(false);
  const assigned = new Set(view.projectIdsFor(conversationId));
  const projects = library.projects.filter((p) => !p.archivedAt || assigned.has(p.id));
  const ignore = () => undefined;

  return (
    <>
      <Menu
        label="Projects"
        items={[
          ...projects.map((p) => ({
            id: p.id,
            label: p.name,
            checked: assigned.has(p.id),
            onSelect: () =>
              void (assigned.has(p.id) ? actions.unassign(p.id, [conversationId]) : actions.assign(p.id, [conversationId])).catch(ignore),
          })),
          { id: '__new', label: 'New project…', icon: <FolderPlus />, separatorBefore: projects.length > 0, onSelect: () => setCreating(true) },
        ]}
        renderTrigger={(props) => (
          <Button {...props} size="sm" icon={<FolderPlus />}>
            Projects
          </Button>
        )}
      />
      <ProjectFormDialog
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={(p) => void actions.assign(p.id, [conversationId]).catch(ignore)}
      />
    </>
  );
}
