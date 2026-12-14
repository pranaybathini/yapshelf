import { fillPrompt, promptVariables, PROMPT_LIMITS, type Prompt } from '@yapshelf/core/model';
import { textStats } from '@yapshelf/core/stats';
import { Button, ConfirmDialog, EmptyState, Input, Select, Textarea } from '@yapshelf/ui';
import { Copy, NotebookPen, Plus, Star, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useActions, useLibrary } from '../context';
import { formatNumber, relativeTime } from '../format';
import { href, navigate } from '../router';

/** Favourites first, then what you used last, then what changed last. */
function ordered(prompts: readonly Prompt[]): Prompt[] {
  return [...prompts].sort(
    (a, b) =>
      Number(b.favoritedAt !== undefined) - Number(a.favoritedAt !== undefined) ||
      (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0) ||
      b.updatedAt - a.updatedAt,
  );
}

export function PromptsView({ selectedId }: { selectedId?: string }) {
  const { prompts } = useLibrary();
  const [text, setText] = useState('');
  const [tag, setTag] = useState('');
  const [onlyStarred, setOnlyStarred] = useState(false);

  const tags = useMemo(() => [...new Set(prompts.flatMap((p) => p.tags ?? []))].sort((a, b) => a.localeCompare(b)), [prompts]);
  const list = useMemo(() => {
    const needle = text.trim().toLowerCase();
    return ordered(prompts).filter(
      (p) =>
        (!onlyStarred || p.favoritedAt !== undefined) &&
        (!tag || (p.tags ?? []).some((t) => t.toLowerCase() === tag.toLowerCase())) &&
        (!needle || p.title.toLowerCase().includes(needle) || p.body.toLowerCase().includes(needle)),
    );
  }, [prompts, text, tag, onlyStarred]);

  const creating = selectedId === 'new';
  const selected = creating ? undefined : prompts.find((p) => p.id === selectedId);

  return (
    <div className="ys-prompts">
      <section className="ys-prompts__list" aria-label="Prompt library">
        <header className="ys-prompts__head">
          <h1 className="ys-library__title">Prompts</h1>
          <Button variant="primary" size="sm" icon={<Plus />} onClick={() => navigate({ name: 'prompts', id: 'new' })}>
            New prompt
          </Button>
        </header>
        {prompts.length ? (
          <>
            <Input label="Search prompts" hideLabel type="search" placeholder="Search prompts" value={text} onChange={(e) => setText(e.target.value)} />
            <div className="ys-prompts__filters">
              <label className="ys-check-inline">
                <input type="checkbox" checked={onlyStarred} onChange={(e) => setOnlyStarred(e.target.checked)} /> Starred
              </label>
              {tags.length ? (
                <Select label="Tag" hideLabel value={tag} onChange={(e) => setTag(e.target.value)} options={[{ value: '', label: 'Any tag' }, ...tags.map((t) => ({ value: t, label: `#${t}` }))]} />
              ) : null}
            </div>
            {list.length ? (
              <ul className="ys-prompts__items">
                {list.map((p) => (
                  <li key={p.id}>
                    <a href={href({ name: 'prompts', id: p.id })} aria-current={p.id === selectedId ? 'page' : undefined}>
                      <span className="ys-prompts__title">
                        {p.favoritedAt !== undefined ? <Star aria-label="Starred" className="ys-inline-icon ys-star is-on" /> : null}
                        {p.title}
                      </span>
                      <span className="ys-prompts__meta">
                        {p.usedCount ? `Used ${p.usedCount}×` : 'Not used yet'}
                        {p.tags?.length ? ` · ${p.tags.map((t) => `#${t}`).join(' ')}` : ''}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ys-muted ys-small">No prompts match.</p>
            )}
          </>
        ) : null}
      </section>

      <section className="ys-prompts__detail" aria-label="Prompt editor">
        {creating ? (
          <PromptEditor key="new" />
        ) : selected ? (
          <PromptEditor key={selected.id} prompt={selected} />
        ) : prompts.length ? (
          <EmptyState icon={<NotebookPen />} title="Pick a prompt" description="Choose one on the left, or write a new one. Put {{name}} in a prompt to fill in different details each time." />
        ) : (
          <EmptyState
            icon={<NotebookPen />}
            title="Keep the prompts you reuse"
            description="Write a prompt once, add {{placeholders}} for the parts that change, and copy it ready to paste. You can also save any message you wrote in a conversation as a prompt."
            action={
              <Button variant="primary" icon={<Plus />} onClick={() => navigate({ name: 'prompts', id: 'new' })}>
                Write a prompt
              </Button>
            }
          />
        )}
      </section>
    </div>
  );
}

function PromptEditor({ prompt }: { prompt?: Prompt }) {
  const actions = useActions();
  const [title, setTitle] = useState(prompt?.title ?? '');
  const [body, setBody] = useState(prompt?.body ?? '');
  const [tagText, setTagText] = useState((prompt?.tags ?? []).join(', '));
  const [values, setValues] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const tags = tagText.split(',').map((t) => t.trim()).filter(Boolean);
  const dirty = !prompt || title !== prompt.title || body !== prompt.body || tags.join('|') !== (prompt.tags ?? []).join('|');
  const variables = useMemo(() => promptVariables(body), [body]);
  const filled = useMemo(() => fillPrompt(body, values), [body, values]);
  const stats = useMemo(() => textStats(filled), [filled]);
  const missing = variables.filter((v) => !values[v]?.trim());

  const save = async () => {
    setBusy(true);
    try {
      if (prompt) await actions.updatePrompt(prompt.id, { title, body, tags });
      else {
        const created = await actions.createPrompt({ title, body, tags });
        navigate({ name: 'prompts', id: created.id }, { replace: true });
      }
    } catch {
      // Reported in the notice region; the draft stays.
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ys-stack">
      <Input label="Name" value={title} maxLength={PROMPT_LIMITS.title} onChange={(e) => setTitle(e.target.value)} />
      <Textarea
        label="Prompt"
        hint="Write {{name}} where something changes each time."
        rows={9}
        maxLength={PROMPT_LIMITS.body}
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <Input label="Tags" hint="Separate several with commas." value={tagText} onChange={(e) => setTagText(e.target.value)} />
      <div className="ys-button-row">
        <Button variant="primary" busy={busy} disabled={!dirty || !title.trim() || !body.trim()} onClick={() => void save()}>
          {prompt ? 'Save changes' : 'Save prompt'}
        </Button>
        {prompt ? (
          <>
            <Button variant="ghost" icon={<Star />} aria-pressed={prompt.favoritedAt !== undefined} onClick={() => void actions.setPromptFavorite(prompt.id, prompt.favoritedAt === undefined).catch(() => undefined)}>
              {prompt.favoritedAt !== undefined ? 'Unstar' : 'Star'}
            </Button>
            <Button variant="danger" icon={<Trash2 />} onClick={() => setConfirmDelete(true)}>
              Delete
            </Button>
          </>
        ) : null}
      </div>

      {prompt ? (
        <section className="ys-prompts__use" aria-label="Use this prompt">
          <h2 className="ys-section__title">Use it</h2>
          {variables.length ? (
            <div className="ys-grid-2">
              {variables.map((v) => (
                <Input key={v} label={v} value={values[v] ?? ''} onChange={(e) => setValues({ ...values, [v]: e.target.value })} />
              ))}
            </div>
          ) : (
            <p className="ys-muted ys-small">No placeholders, so it is copied as written.</p>
          )}
          <pre className="ys-export-preview" tabIndex={0} aria-label="The finished prompt">
            {filled}
          </pre>
          <div className="ys-button-row">
            <Button variant="secondary" icon={<Copy />} disabled={dirty} onClick={() => void actions.usePrompt(prompt.id, filled).catch(() => undefined)}>
              Copy prompt
            </Button>
            <span className="ys-muted ys-small" role="status">
              {formatNumber(stats.words)} words, ≈ {formatNumber(stats.tokens)} tokens
              {missing.length ? `. Not filled in: ${missing.join(', ')}` : ''}
              {dirty ? '. Save your changes to copy.' : ''}
            </span>
          </div>
          <p className="ys-muted ys-small">
            {prompt.lastUsedAt ? `Last used ${relativeTime(prompt.lastUsedAt)}. ` : ''}
            {prompt.source ? (
              <a href={href({ name: 'conversations', id: prompt.source.conversationId, messageId: prompt.source.messageId })}>Saved from a conversation</a>
            ) : null}
          </p>
          <ConfirmDialog
            open={confirmDelete}
            title={`Delete “${prompt.title}”?`}
            message="The prompt is removed from your library. It is still in any backup you made earlier."
            confirmLabel="Delete"
            onCancel={() => setConfirmDelete(false)}
            onConfirm={async () => {
              try {
                await actions.deletePrompt(prompt.id);
                navigate({ name: 'prompts' });
              } catch {
                // Reported in the notice region.
              }
            }}
          />
        </section>
      ) : null}
    </div>
  );
}
