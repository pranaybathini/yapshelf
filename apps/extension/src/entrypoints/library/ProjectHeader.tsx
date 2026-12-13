import { useId, useState, type FormEvent } from 'react';
import type { Project } from '@yapshelf/core/model';
import { plural } from '../../ui/format';

/** Shown above the list when a project is selected: rename, archive, delete. */
export function ProjectHeader(props: {
  project: Project;
  conversationCount: number;
  itemCount: number;
  onRename: (name: string) => Promise<string | null>;
  onArchive: (archived: boolean) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const { project, conversationCount, itemCount, onRename, onArchive, onDelete, onClose } = props;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(project.name);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const archived = project.archivedAt !== undefined;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = await onRename(name);
    if (problem) return setError(problem);
    setError(null);
    setEditing(false);
  };

  return (
    <div className="project-header" data-testid="project-header">
      {editing ? (
        <form className="inline-form" onSubmit={(e) => void submit(e)}>
          <label htmlFor={inputId} className="visually-hidden">
            Project name
          </label>
          <input id={inputId} type="text" autoFocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} data-testid="project-rename-input" />
          <button type="submit" className="btn btn-small btn-primary" disabled={!name.trim()}>
            Save
          </button>
          <button
            type="button"
            className="btn btn-small"
            onClick={() => {
              setEditing(false);
              setName(project.name);
              setError(null);
            }}
          >
            Cancel
          </button>
        </form>
      ) : (
        <div>
          <h2 className="project-title" data-testid="project-title">
            {project.name}
            {archived && <span className="faint"> (archived)</span>}
          </h2>
          <p className="faint" style={{ margin: 0 }}>
            {plural(conversationCount, 'chat')}, {plural(itemCount, 'highlight or note', 'highlights and notes')}
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="faint" style={{ color: 'var(--danger)', margin: 0 }}>
          {error}
        </p>
      )}
      {!editing && (
        <div className="project-actions">
          <button
            type="button"
            className="btn btn-small"
            onClick={() => {
              setName(project.name);
              setEditing(true);
            }}
            data-testid="project-rename"
          >
            Rename
          </button>
          <button type="button" className="btn btn-small" onClick={() => onArchive(!archived)} data-testid="project-archive">
            {archived ? 'Restore' : 'Archive'}
          </button>
          <button type="button" className="btn btn-small btn-danger" onClick={onDelete} data-testid="project-delete">
            Delete
          </button>
          <button type="button" className="btn btn-small" onClick={onClose} aria-label="Show all conversations">
            Show all
          </button>
        </div>
      )}
    </div>
  );
}
