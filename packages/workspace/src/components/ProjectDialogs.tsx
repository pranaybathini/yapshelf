import { Button, Checkbox, ConfirmDialog, Dialog, Input, Select, Textarea } from '@yapshelf/ui';
import { projectSchema, type Project } from '@yapshelf/core/model';
import { useId, useState, type FormEvent } from 'react';
import { useActions, useLibrary } from '../context';
import { projectPath, withDescendants } from '../data/project-tree';

const COLORS = projectSchema.shape.color.unwrap().options;
type Color = (typeof COLORS)[number];
const COLOR_LABELS: Record<Color, string> = { ink: 'Ink', moss: 'Moss', clay: 'Clay', sky: 'Sky', plum: 'Plum', sand: 'Sand' };

export interface ProjectFormValue {
  name: string;
  description: string;
  color: Color;
}

/** Create or edit a project's name, description and colour. */
export function ProjectFormDialog({
  open,
  onClose,
  project,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  /** Edit this project; omit to create a new one. */
  project?: Project;
  onSaved?: (p: Project) => void;
}) {
  return open ? <ProjectForm onClose={onClose} project={project} onSaved={onSaved} /> : null;
}

function ProjectForm({ onClose, project, onSaved }: { onClose: () => void; project?: Project; onSaved?: (p: Project) => void }) {
  const actions = useActions();
  const library = useLibrary();
  const [parentId, setParentId] = useState(project?.parentId ?? '');
  const [value, setValue] = useState<ProjectFormValue>({
    name: project?.name ?? '',
    description: project?.description ?? '',
    color: project?.color ?? 'moss',
  });
  const blocked = project ? withDescendants(library.projects, project.id) : new Set<string>();
  const parentChoices = library.projects.filter((p) => !p.archivedAt && !blocked.has(p.id));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const formId = useId();
  const legendId = useId();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!value.name.trim()) {
      setError('Name the project.');
      return;
    }
    setBusy(true);
    try {
      const input = { name: value.name.trim(), description: value.description.trim() || undefined, color: value.color };
      let saved = project ? await actions.updateProject(project.id, input) : await actions.createProject(input);
      if ((parentId || undefined) !== (saved.parentId || undefined)) saved = await actions.moveProject(saved.id, parentId || undefined);
      onSaved?.(saved);
      onClose();
    } catch {
      // The notice region already explains the failure; keep the dialog open.
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={project ? 'Edit project' : 'New project'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form={formId} busy={busy}>
            {project ? 'Save' : 'Create project'}
          </Button>
        </>
      }
    >
      <form id={formId} className="ys-stack" onSubmit={submit} noValidate>
        <Input
          label="Name"
          value={value.name}
          maxLength={120}
          required
          error={error}
          onChange={(e) => {
            setError(undefined);
            setValue({ ...value, name: e.target.value });
          }}
        />
        <Textarea
          label="Description"
          hint="Optional. What is this project about?"
          value={value.description}
          maxLength={2000}
          rows={3}
          onChange={(e) => setValue({ ...value, description: e.target.value })}
        />
        <Select
          label="Inside"
          hint="Optional. Nest this project under another."
          value={parentId}
          onChange={(e) => setParentId(e.target.value)}
          options={[{ value: '', label: 'Top level' }, ...parentChoices.map((p) => ({ value: p.id, label: projectPath(library.projects, p.id) }))]}
        />
        <fieldset className="ys-fieldset">
          <legend id={legendId} className="ys-field__label">
            Colour
          </legend>
          <div className="ys-swatches" role="radiogroup" aria-labelledby={legendId}>
            {COLORS.map((c) => (
              <label key={c} className="ys-swatch">
                <input type="radio" name={`${formId}-color`} value={c} checked={value.color === c} onChange={() => setValue({ ...value, color: c })} />
                <span className="ys-swatch__dot" style={{ background: `var(--ys-project-${c})` }} aria-hidden="true" />
                {COLOR_LABELS[c]}
              </label>
            ))}
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}

/** Deletes a project. Conversations are never deleted; knowledge is kept unless the user opts in. */
export function DeleteProjectDialog({ project, open, onClose, onDeleted }: { project: Project; open: boolean; onClose: () => void; onDeleted: () => void }) {
  const actions = useActions();
  const [deleteKnowledge, setDeleteKnowledge] = useState(false);
  return (
    <ConfirmDialog
      open={open}
      title={`Delete “${project.name}”?`}
      message="Its conversations stay in your library; they are only removed from this project. Its memory and revision history are deleted."
      confirmLabel="Delete project"
      onCancel={() => {
        setDeleteKnowledge(false);
        onClose();
      }}
      onConfirm={async () => {
        try {
          await actions.deleteProject(project.id, !deleteKnowledge);
          onDeleted();
        } catch {
          // Reported in the notice region.
        }
      }}
    >
      <Checkbox
        label="Also delete the project’s knowledge"
        hint="Off by default: decisions, notes and highlights are kept and stay searchable."
        checked={deleteKnowledge}
        onChange={(e) => setDeleteKnowledge(e.target.checked)}
      />
    </ConfirmDialog>
  );
}
