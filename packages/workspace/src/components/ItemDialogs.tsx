import { Button, Dialog, Select, Textarea, Input } from '@yapshelf/ui';
import { KNOWLEDGE_TYPES, type KnowledgeItem, type KnowledgeType } from '@yapshelf/core/model';
import { useId, useState, type FormEvent } from 'react';
import { useActions, useLibrary } from '../context';
import { formatDate, typeLabel } from '../format';

const TYPE_OPTIONS = KNOWLEDGE_TYPES.map((t) => ({ value: t, label: typeLabel(t) }));

interface ItemFormValue {
  type: KnowledgeType;
  title: string;
  content: string;
  comment: string;
  projectId: string;
}

/** Create a note-like item, or edit any item's text, type and project. */
export function ItemFormDialog({
  open,
  onClose,
  item,
  defaults,
}: {
  open: boolean;
  onClose: () => void;
  item?: KnowledgeItem;
  defaults?: Partial<ItemFormValue>;
}) {
  return open ? <ItemForm onClose={onClose} item={item} defaults={defaults} /> : null;
}

function ItemForm({ onClose, item, defaults }: { onClose: () => void; item?: KnowledgeItem; defaults?: Partial<ItemFormValue> }) {
  const actions = useActions();
  const library = useLibrary();
  const formId = useId();
  const [value, setValue] = useState<ItemFormValue>({
    type: item?.type ?? defaults?.type ?? 'note',
    title: item?.title ?? defaults?.title ?? '',
    content: item?.content ?? defaults?.content ?? '',
    comment: item?.comment ?? '',
    projectId: item?.projectId ?? defaults?.projectId ?? '',
  });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!value.content.trim()) {
      setError('Write something first.');
      return;
    }
    setBusy(true);
    try {
      if (item) {
        await actions.updateItem(item.id, {
          type: value.type,
          title: value.title.trim() || item.title,
          content: value.content,
          comment: value.comment.trim() || undefined,
          projectId: value.projectId || undefined,
        });
      } else {
        await actions.createItem({
          type: value.type,
          title: value.title.trim() || undefined,
          content: value.content,
          comment: value.comment.trim() || undefined,
          projectId: value.projectId || undefined,
        });
      }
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
      title={item ? 'Edit item' : 'New item'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form={formId} busy={busy}>
            Save
          </Button>
        </>
      }
    >
      <form id={formId} className="ys-stack" onSubmit={submit} noValidate>
        <div className="ys-grid-2">
          <Select label="Type" value={value.type} options={TYPE_OPTIONS} onChange={(e) => setValue({ ...value, type: e.target.value as KnowledgeType })} />
          <Select
            label="Project"
            value={value.projectId}
            onChange={(e) => setValue({ ...value, projectId: e.target.value })}
            options={[{ value: '', label: 'No project' }, ...library.projects.map((p) => ({ value: p.id, label: p.archivedAt ? `${p.name} (archived)` : p.name }))]}
          />
        </div>
        <Input label="Title" hint="Optional. Taken from the text when left empty." maxLength={200} value={value.title} onChange={(e) => setValue({ ...value, title: e.target.value })} />
        <Textarea
          label="Text"
          hint="Markdown is fine."
          rows={8}
          maxLength={20000}
          required
          error={error}
          value={value.content}
          onChange={(e) => {
            setError(undefined);
            setValue({ ...value, content: e.target.value });
          }}
        />
        <Textarea label="Comment" hint="Optional" rows={2} maxLength={5000} value={value.comment} onChange={(e) => setValue({ ...value, comment: e.target.value })} />
      </form>
    </Dialog>
  );
}

/**
 * Records that `decision` was replaced, either by another existing decision or by a new one
 * written here. History is kept: both decisions stay, linked to each other.
 */
export function SupersedeDialog({ decision, open, onClose }: { decision: KnowledgeItem; open: boolean; onClose: () => void }) {
  return open ? <Supersede decision={decision} onClose={onClose} /> : null;
}

function Supersede({ decision, onClose }: { decision: KnowledgeItem; onClose: () => void }) {
  const actions = useActions();
  const library = useLibrary();
  const formId = useId();
  const candidates = library.items.filter(
    (i) => i.type === 'decision' && i.id !== decision.id && !i.supersedes && !i.supersededBy && i.review !== 'rejected',
  );
  const sameProject = candidates.filter((i) => decision.projectId && i.projectId === decision.projectId);
  const ordered = [...sameProject, ...candidates.filter((i) => !sameProject.includes(i))];
  const [choice, setChoice] = useState(ordered[0]?.id ?? '__new');
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (choice === '__new' && !text.trim()) {
      setError('Write the new decision.');
      return;
    }
    setBusy(true);
    try {
      let replacementId = choice;
      if (choice === '__new') {
        const created = await actions.createItem({ type: 'decision', content: text, projectId: decision.projectId, conversationId: undefined });
        replacementId = created.item.id;
      }
      await actions.supersede(decision.id, replacementId);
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
      title="Mark as replaced"
      description={`“${decision.title}” stays in the history, marked as replaced.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form={formId} busy={busy}>
            Record replacement
          </Button>
        </>
      }
    >
      <form id={formId} className="ys-stack" onSubmit={submit} noValidate>
        <Select
          label="Replaced by"
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
          options={[
            ...ordered.map((d) => ({ value: d.id, label: `${d.title} (${formatDate(d.createdAt)})` })),
            { value: '__new', label: 'A new decision…' },
          ]}
        />
        {choice === '__new' ? (
          <Textarea
            label="New decision"
            rows={4}
            value={text}
            error={error}
            onChange={(e) => {
              setError(undefined);
              setText(e.target.value);
            }}
          />
        ) : null}
      </form>
    </Dialog>
  );
}
