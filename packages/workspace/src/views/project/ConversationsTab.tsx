import { ExtractSelection } from '../../components/ExtractSelection';
import { Button, Checkbox, Dialog, EmptyState, IconButton, Input } from '@yapshelf/ui';
import type { Project } from '@yapshelf/core/model';
import { Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ProviderAvatar } from '../../components/common';
import { useActions, useLibrary, useView } from '../../context';
import { formatDate, formatNumber, plural } from '../../format';
import { href } from '../../router';

export function ConversationsTab({ project }: { project: Project }) {
  const library = useLibrary();
  const view = useView();
  const actions = useActions();
  const [adding, setAdding] = useState(false);
  const ids = view.conversationIdsFor(project.id);
  const conversations = ids
    .map((id) => library.conversationsById.get(id))
    .filter((c) => c !== undefined)
    .sort((a, b) => (b.updatedAt ?? b.savedAt) - (a.updatedAt ?? a.savedAt));

  return (
    <div className="ys-stack">
      <div className="ys-inline ys-inline--between">
        <p className="ys-muted">{plural(conversations.length, 'conversation')}</p>
        <Button icon={<Plus />} onClick={() => setAdding(true)}>
          Add conversations
        </Button>
      </div>
      {conversations.length > 0 && <ExtractSelection key={project.id} conversations={conversations} projectId={project.id} />}
      {conversations.length ? (
        <ul className="ys-list">
          {conversations.map((c) => (
            <li key={c.id} className="ys-list__row ys-list__row--static">
              <ProviderAvatar provider={c.provider} />
              <a className="ys-list__title" href={href({ name: 'conversations', id: c.id })}>
                {c.title}
              </a>
              <span className="ys-list__meta">{formatDate(c.updatedAt ?? c.savedAt)}</span>
              <IconButton size="sm" label={`Remove “${c.title}” from this project`} icon={<X />} onClick={() => void actions.unassign(project.id, [c.id]).catch(() => undefined)} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState level={3} title="No conversations in this project" description="Add conversations here or use the Projects button while reading one." />
      )}
      {adding ? <AddConversationsDialog project={project} existing={new Set(ids)} onClose={() => setAdding(false)} /> : null}
    </div>
  );
}

const SHOW = 200;

function AddConversationsDialog({ project, existing, onClose }: { project: Project; existing: Set<string>; onClose: () => void }) {
  const library = useLibrary();
  const actions = useActions();
  const [filter, setFilter] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const candidates = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return library.conversations.filter((c) => !existing.has(c.id) && (!needle || c.title.toLowerCase().includes(needle)));
  }, [library.conversations, existing, filter]);

  const add = async () => {
    setBusy(true);
    try {
      await actions.assign(project.id, [...picked]);
      onClose();
    } catch {
      // Reported in the notice region.
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={`Add to “${project.name}”`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!picked.size} busy={busy} onClick={() => void add()}>
            {picked.size ? `Add ${plural(picked.size, 'conversation')}` : 'Add'}
          </Button>
        </>
      }
    >
      <Input label="Filter by title" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} />
      {candidates.length ? (
        <div className="ys-pick-list" role="group" aria-label="Conversations">
          {candidates.slice(0, SHOW).map((c) => (
            <Checkbox
              key={c.id}
              label={
                <span className="ys-inline">
                  <ProviderAvatar provider={c.provider} />
                  {c.title}
                </span>
              }
              checked={picked.has(c.id)}
              onChange={(e) =>
                setPicked((prev) => {
                  const next = new Set(prev);
                  if (e.target.checked) next.add(c.id);
                  else next.delete(c.id);
                  return next;
                })
              }
            />
          ))}
          {candidates.length > SHOW ? (
            <p className="ys-small ys-muted">
              Showing {SHOW} of {formatNumber(candidates.length)}. Filter to find others.
            </p>
          ) : null}
        </div>
      ) : (
        <p className="ys-muted">{library.conversations.length ? 'Nothing matches or everything is already here.' : 'Your library has no conversations yet.'}</p>
      )}
    </Dialog>
  );
}
