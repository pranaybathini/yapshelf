import { Button, Dialog, Select, Textarea } from '@yapshelf/ui';
import { HIGHLIGHT_TYPES, type HighlightType } from '@yapshelf/core/model';
import { useId, useState, type FormEvent } from 'react';
import { useActions, useLibrary, useView } from '../context';
import { typeLabel } from '../format';

export interface HighlightDraft {
  conversationId: string;
  messageId: string;
  /** Selected text; undefined highlights the whole message. */
  passage?: string;
  /** Shown in the dialog so the user sees what they are saving. */
  preview: string;
}

const TYPE_HINTS: Record<HighlightType, string> = {
  decision: 'Something you settled on',
  idea: 'Worth exploring later',
  question: 'Still open',
  note: 'Anything else to keep',
};

export function HighlightComposer({ draft, onClose }: { draft: HighlightDraft | undefined; onClose: () => void }) {
  return draft ? <Composer draft={draft} onClose={onClose} /> : null;
}

function Composer({ draft, onClose }: { draft: HighlightDraft; onClose: () => void }) {
  const actions = useActions();
  const library = useLibrary();
  const view = useView();
  const assigned = view.projectIdsFor(draft.conversationId);
  const [type, setType] = useState<HighlightType>('decision');
  const [comment, setComment] = useState('');
  const [projectId, setProjectId] = useState(assigned.length === 1 ? assigned[0]! : '');
  const [busy, setBusy] = useState(false);
  const formId = useId();
  const legendId = useId();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await actions.highlight({
        conversationId: draft.conversationId,
        messageId: draft.messageId,
        type,
        passage: draft.passage,
        comment: comment.trim() || undefined,
        projectId: projectId || undefined,
      });
      onClose();
    } catch {
      // Reported in the notice region; keep the dialog so nothing typed is lost.
    } finally {
      setBusy(false);
    }
  };

  const preview = draft.preview.length > 400 ? `${draft.preview.slice(0, 399)}…` : draft.preview;
  return (
    <Dialog
      open
      onClose={onClose}
      title={draft.passage ? 'Highlight passage' : 'Highlight message'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form={formId} busy={busy}>
            Save highlight
          </Button>
        </>
      }
    >
      <form id={formId} className="ys-stack" onSubmit={submit}>
        <blockquote className="ys-quote">{preview}</blockquote>
        <fieldset className="ys-fieldset">
          <legend id={legendId} className="ys-field__label">
            Type
          </legend>
          <div className="ys-type-picker" role="radiogroup" aria-labelledby={legendId}>
            {HIGHLIGHT_TYPES.map((t) => (
              <label key={t} className={`ys-type-option ys-tone-${t}`}>
                <input type="radio" name={`${formId}-type`} value={t} checked={type === t} onChange={() => setType(t)} />
                <span className="ys-type-option__swatch" aria-hidden="true" />
                <span className="ys-type-option__label">{typeLabel(t)}</span>
                <span className="ys-type-option__hint">{TYPE_HINTS[t]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Textarea label="Comment" hint="Optional" rows={3} maxLength={5000} value={comment} onChange={(e) => setComment(e.target.value)} />
        <Select
          label="Project"
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          options={[{ value: '', label: 'No project' }, ...library.projects.filter((p) => !p.archivedAt).map((p) => ({ value: p.id, label: p.name }))]}
        />
      </form>
    </Dialog>
  );
}
