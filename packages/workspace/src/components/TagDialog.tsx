import { Button, Dialog, Input } from '@yapshelf/ui';
import { useState } from 'react';
import { suggestTags } from '@yapshelf/core/organize';
import { useLibrary, useActions } from '../context';
import { useKept } from '../data/kept';

/** Adds tags to one or more conversations. Existing tags are offered as one-click chips. */
export function TagDialog({ ids, onClose, onDone }: { ids: string[] | undefined; onClose: () => void; onDone?: () => void }) {
  return ids ? <TagDialogBody ids={ids} onClose={onClose} onDone={onDone} /> : null;
}

function TagDialogBody({ ids, onClose, onDone }: { ids: string[]; onClose: () => void; onDone?: () => void }) {
  const actions = useActions();
  const kept = useKept();
  const library = useLibrary();
  const recommendations = suggestTags(
    ids.map((id) => library.conversationsById.get(id)).filter((c) => c !== undefined),
    kept.tags.map((t) => t.tag),
  );
  const [text, setText] = useState('');
  const typed = text
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  const apply = async (tags: string[]) => {
    if (!tags.length) return;
    try {
      await actions.addTags(ids, tags);
      onDone?.();
      onClose();
    } catch {
      // Reported in the notice region.
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={ids.length === 1 ? 'Add tags' : `Add tags to ${ids.length} conversations`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!typed.length} onClick={() => void apply(typed)}>
            Add
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void apply(typed);
        }}
      >
        <Input
          label="Tags"
          hint="Separate several with commas."
          placeholder="research, kafka"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
        />
      </form>
      {recommendations.length > 0 && (
        <div className="ys-stack">
          <p className="ys-small ys-muted">Suggested from titles and opening questions</p>
          <div className="ys-button-row">
            {recommendations.map((tag) => (
              <Button key={tag} size="sm" disabled={typed.includes(tag)} onClick={() => setText([...typed, tag].join(', '))}>
                #{tag}
              </Button>
            ))}
          </div>
        </div>
      )}
      {kept.tags.length ? (
        <ul className="ys-terms" aria-label="Tags already in use">
          {kept.tags.slice(0, 20).map((t) => (
            <li key={t.tag}>
              <a
                href="#tag"
                onClick={(e) => {
                  e.preventDefault();
                  void apply([t.tag]);
                }}
              >
                #{t.tag} <span>{t.count}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </Dialog>
  );
}
