import { useId, useState, type FormEvent } from 'react';
import type { Project } from '@yapshelf/core/model';

/** The sidebar's project list: pick one to filter, or create a new one. */
export function ProjectsNav(props: {
  projects: Project[];
  counts: Map<string, number>;
  selectedId: string | null;
  showArchived: boolean;
  onSelect: (id: string | null) => void;
  onCreate: (name: string) => Promise<string | null>;
  onToggleArchived: () => void;
}) {
  const { projects, counts, selectedId, showArchived, onSelect, onCreate, onToggleArchived } = props;
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const visible = projects.filter((p) => showArchived || p.archivedAt === undefined || p.id === selectedId);
  const archivedCount = projects.filter((p) => p.archivedAt !== undefined).length;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = await onCreate(name);
    if (problem) {
      setError(problem);
      return;
    }
    setName('');
    setError(null);
    setAdding(false);
  };

  return (
    <nav aria-labelledby={`${inputId}-heading`} className="projects-nav" data-testid="projects-nav">
      <div className="nav-heading">
        <h2 className="section-label" id={`${inputId}-heading`}>
          Projects
        </h2>
        <button type="button" className="link-btn small" onClick={() => setAdding((a) => !a)} aria-expanded={adding} data-testid="project-new">
          + New
        </button>
      </div>
      {adding && (
        <form className="stack-tight" onSubmit={(e) => void submit(e)}>
          <label htmlFor={inputId} className="visually-hidden">
            Project name
          </label>
          <div className="inline-form">
            <input
              id={inputId}
              type="text"
              autoFocus
              maxLength={120}
              placeholder="Project name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setAdding(false);
              }}
              data-testid="project-name-input"
            />
            <button type="submit" className="btn btn-small" disabled={!name.trim()} data-testid="project-create">
              Add
            </button>
          </div>
          {error && (
            <p className="faint" role="alert" style={{ color: 'var(--danger)', margin: 0 }}>
              {error}
            </p>
          )}
        </form>
      )}
      {visible.length === 0 && !adding && <p className="faint nav-empty">Group related chats, highlights and notes into a project.</p>}
      {visible.map((p) => (
        <button
          key={p.id}
          type="button"
          className={`filter ${selectedId === p.id ? 'active' : ''}`}
          aria-pressed={selectedId === p.id}
          onClick={() => onSelect(selectedId === p.id ? null : p.id)}
          data-testid="project-filter"
        >
          <span className="filter-name">
            {p.name}
            {p.archivedAt !== undefined && <span className="faint"> (archived)</span>}
          </span>
          <span className="filter-count">{(counts.get(p.id) ?? 0).toLocaleString()}</span>
        </button>
      ))}
      {archivedCount > 0 && (
        <button type="button" className="link-btn small" onClick={onToggleArchived}>
          {showArchived ? 'Hide archived' : `Show archived (${archivedCount})`}
        </button>
      )}
    </nav>
  );
}
