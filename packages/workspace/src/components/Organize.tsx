import { suggestProjects } from '@yapshelf/core/organize';
import { Button, Dialog, Checkbox, Input } from '@yapshelf/ui';
import { useState } from 'react';
import { useLibrary, useActions } from '../context';
import { snapshotOf } from '../data/store';
import { plural } from '../format';
import { href } from '../router';

export function Organize({ close }: { close: () => void }) {
  const lib = useLibrary();
  const actions = useActions();
  const [groups, setGroups] = useState(() => suggestProjects(snapshotOf(lib)));
  const [chosen, setChosen] = useState(new Set<number>());
  const [busy, setBusy] = useState(false);
  const selected = groups.filter((_, i) => chosen.has(i));
  return (
    <Dialog
      open
      onClose={close}
      title="Auto-organize"
      footer={
        <Button
          busy={busy}
          disabled={!selected.length || selected.some((g) => !g.name.trim())}
          variant="primary"
          onClick={async () => {
            setBusy(true);
            try {
              await actions.organize(selected);
              close();
            } catch {
              setBusy(false);
            }
          }}
        >
          File{' '}
          {plural(
            selected.reduce((n, g) => n + g.ids.length, 0),
            'chat',
          )}
        </Button>
      }
    >
      <p>
        Review groups found on this device. Filed and archived chats stay where they are. Matching project names reuse the
        existing project.
      </p>
      {groups.length ? (
        <>
          <Button
            size="sm"
            onClick={() => setChosen(chosen.size === groups.length ? new Set() : new Set(groups.map((_, i) => i)))}
          >
            {chosen.size === groups.length ? 'Clear selection' : 'Select all'}
          </Button>
          {groups.map((g, i) => (
            <section className="ys-group-plan" key={i}>
              <Checkbox
                label={(g.projectId ? 'Add to ' : 'Create ') + g.name}
                checked={chosen.has(i)}
                onChange={(e) => {
                  const next = new Set(chosen);
                  if (e.target.checked) next.add(i);
                  else next.delete(i);
                  setChosen(next);
                }}
              />
              {!g.projectId && (
                <Input
                  label={'Project name ' + (i + 1)}
                  hideLabel
                  value={g.name}
                  onChange={(e) => setGroups(groups.map((x, j) => (i === j ? { ...x, name: e.target.value } : x)))}
                />
              )}
              <details>
                <summary>{plural(g.ids.length, 'chat')}</summary>
                {g.ids.map((id) => (
                  <p key={id}>
                    <a href={href({ name: 'conversations', id })} target="_blank" rel="noopener noreferrer">
                      {lib.conversationsById.get(id)?.title}
                    </a>
                  </p>
                ))}
              </details>
            </section>
          ))}
        </>
      ) : (
        <p>No clear matches yet. Save more chats on the same topic or name a project after its subject.</p>
      )}
    </Dialog>
  );
}
