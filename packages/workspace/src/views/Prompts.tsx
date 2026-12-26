import {History} from '../components/StudioData';
import { fillPrompt, promptVariables, PROMPT_LIMITS, type Prompt } from '@yapshelf/core/model';
import { textStats } from '@yapshelf/core/stats';
import { Button, ConfirmDialog, IconButton, Input, Select, Textarea } from '@yapshelf/ui';
import {
  ArrowLeft,
  ArrowUpRight,
  CodeXml,
  Copy,
  Files,
  ListChecks,
  Pencil,
  Plus,
  Scale,
  Feather,
  Star,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { useActions, useLibrary } from '../context';
import { formatNumber, relativeTime } from '../format';
import { siteNames } from '@yapshelf/core/hosts';
import { href, navigate } from '../router';

type Draft = Pick<Prompt, 'title' | 'body' | 'tags'>;

const starters = [
  {
    title: 'Polish a draft',
    icon: Feather,
    tags: ['writing'],
    description: 'Adjust tone and clarity without losing your voice.',
    body: 'Rewrite the draft for {{audience}} in a {{tone}} tone. Keep my meaning and all factual details. Cut repetition and return only the revision.\n\n{{draft}}',
  },
  {
    title: 'Compare options',
    icon: Scale,
    tags: ['planning'],
    description: 'Weigh trade-offs and make a decision.',
    body: 'Compare {{options}} for {{goal}}. My constraints are {{constraints}}. Show the trade-offs in a table, recommend one option and explain what would change your recommendation.',
  },
  {
    title: 'Turn notes into actions',
    icon: ListChecks,
    tags: ['meetings'],
    description: 'Pull out decisions, owners and open questions.',
    body: 'Separate these notes into decisions, tasks and open questions. For each task include the owner and due date if stated. Mark missing details as unassigned.\n\n{{notes}}',
  },
  {
    title: 'Review code',
    icon: CodeXml,
    tags: ['development'],
    description: 'Find edge cases and missing tests.',
    body: 'Review the code against this requirement: {{requirement}}. Prioritize correctness issues by impact. Give a failing example and a regression test for each.\n\n{{code}}',
  },
];

/** Favourites first, then what you used last, then what changed last. */
function ordered(prompts: readonly Prompt[], sort: string): Prompt[] {
  if (sort === 'title') return [...prompts].sort((a, b) => a.title.localeCompare(b.title));
  if (sort === 'used') return [...prompts].sort((a, b) => b.usedCount - a.usedCount);
  if (sort === 'edited') return [...prompts].sort((a, b) => b.updatedAt - a.updatedAt);
  return [...prompts].sort(
    (a, b) =>
      Number(b.favoritedAt !== undefined) - Number(a.favoritedAt !== undefined) ||
      (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0) ||
      b.updatedAt - a.updatedAt,
  );
}

export function PromptsView({ selectedId }: { selectedId?: string }) {
  const { prompts } = useLibrary();
  const [sort, setSort] = useState('smart');
  // Carry trial inputs across the route change while the live library catches up.
  const [trial, setTrial] = useState<{ id: string; values: Record<string, string> }>();
  const [draft, setDraft] = useState<Draft>();
  const start = (template?: Draft) => {
    setTrial(undefined);
    setDraft(template);
    navigate({ name: 'prompts', id: 'new' });
  };
  const [text, setText] = useState('');
  const [tag, setTag] = useState('');
  const [onlyStarred, setOnlyStarred] = useState(false);

  const tags = useMemo(() => [...new Set(prompts.flatMap((p) => p.tags ?? []))].sort((a, b) => a.localeCompare(b)), [prompts]);
  const list = useMemo(() => {
    const needle = text.trim().toLowerCase();
    return ordered(prompts, sort).filter(
      (p) =>
        (!onlyStarred || p.favoritedAt !== undefined) &&
        (!tag || (p.tags ?? []).some((t) => t.toLowerCase() === tag.toLowerCase())) &&
        (!needle ||
          p.title.toLowerCase().includes(needle) ||
          p.body.toLowerCase().includes(needle) ||
          p.tags?.some((t) => t.toLowerCase().includes(needle))),
    );
  }, [prompts, text, tag, onlyStarred, sort]);

  const creating = selectedId === 'new';
  const selected = creating ? undefined : prompts.find((p) => p.id === selectedId);

  return (
    <div className="ys-prompts" data-empty={!prompts.length} data-detail={!!selected || creating}>
      <h1 className="ys-visually-hidden">Prompts</h1>
      <section className="ys-prompts__list" aria-label="Prompt library">
        <header className="ys-prompts__head">
          <span className="ys-library__title" aria-hidden="true">Prompts</span>
          <Button variant="primary" size="sm" icon={<Plus />} disabled={creating} onClick={() => start()}>
            New prompt
          </Button>
        </header>
        {prompts.length ? (
          <>
            <div className="ys-button-row"><Button size="sm" onClick={()=>navigate({name:'studio',tool:'Collections'})}>Collections</Button><Button size="sm" variant="ghost" onClick={()=>navigate({name:'studio',tool:'Duplicates'})}>Find duplicates</Button></div>
            <Input
              label="Search prompts"
              hideLabel
              type="search"
              placeholder="Search names, text or tags"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="ys-prompts__filters">
              <label className="ys-check-inline">
                <input type="checkbox" checked={onlyStarred} onChange={(e) => setOnlyStarred(e.target.checked)} /> Starred
              </label>
              {tags.length ? (
                <Select
                  label="Tag"
                  hideLabel
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  options={[{ value: '', label: 'Any tag' }, ...tags.map((t) => ({ value: t, label: `#${t}` }))]}
                />
              ) : null}
            </div>
            <div className="ys-prompts__head">
              <span className="ys-muted ys-small">{list.length} saved</span>
              <Select
                label="Sort prompts"
                hideLabel
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                options={[
                  { value: 'smart', label: 'Stars & recent' },
                  { value: 'used', label: 'Most used' },
                  { value: 'edited', label: 'Last edited' },
                  { value: 'title', label: 'Name A–Z' },
                ]}
              />
            </div>
            {list.length ? (
              <ul className="ys-prompts__items">
                {list.map((p) => (
                  <li key={p.id}>
                    <a href={href({ name: 'prompts', id: p.id })} aria-current={p.id === selectedId ? 'page' : undefined}>
                      <span className="ys-prompts__title">
                        {p.favoritedAt !== undefined ? (
                          <Star aria-label="Starred" className="ys-inline-icon ys-star is-on" />
                        ) : null}
                        {p.title}
                      </span>
                      <span className="ys-prompts__snippet">{p.body.slice(0, 140)}</span>
                      <span className="ys-prompts__meta">
                        {p.usedCount ? `Used ${p.usedCount}×` : 'Not used yet'}
                        {p.tags?.length ? ` · ${p.tags.map((t) => `#${t}`).join(' ')}` : ''}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <div>
                No prompts match.{' '}
                <Button
                  size="sm"
                  onClick={() => {
                    setText('');
                    setOnlyStarred(false);
                    setTag('');
                  }}
                >
                  Clear filters
                </Button>
              </div>
            )}
          </>
        ) : null}
      </section>

      <section className="ys-prompts__detail" aria-label="Prompt editor">
        {creating || selected ? (
          <PromptEditor
            key={selected?.id ?? 'new'}
            trial={trial && selected?.id === trial.id ? trial.values : undefined}
            onCreated={(id, values) => flushSync(() => setTrial({ id, values }))}
            onClearTrial={() => setTrial(undefined)}
            prompt={selected}
            draft={creating ? draft : undefined}
            start={start}
          />
        ) : (
          <div className="ys-starters">
            <h2>{prompts.length ? 'Start from a template' : 'Keep the prompts you reuse'}</h2>
            <p>
              Choose a starter or write your own. Add <code>{'{{fields}}'}</code> for details that change each time.
            </p>
            {!prompts.length && (
              <Button variant="primary" icon={<Plus />} onClick={() => start()}>
                Write a prompt
              </Button>
            )}
            <p className="ys-small">With the extension, type / in an empty message on {siteNames('or')} to insert a saved prompt.</p>
            <div className="ys-starters__grid">
              {starters.map(({ icon: Icon, ...template }) => (
                <button key={template.title} onClick={() => start(template)}>
                  <Icon aria-hidden="true" />
                  <ArrowUpRight aria-hidden="true" />
                  <strong>{template.title}</strong>
                  <span>{template.description}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function PromptEditor({
  prompt,
  draft,
  start,
  onCreated,
  trial,
  onClearTrial,
}: {
  trial?: Record<string, string>;
  onClearTrial: () => void;
  onCreated: (id: string, values: Record<string, string>) => void;
  prompt?: Prompt;
  draft?: Draft;
  start: (template: Draft) => void;
}) {
  const actions = useActions();
  const initial = prompt ?? draft;
  const [editing, setEditing] = useState(!prompt);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  const [tagText, setTagText] = useState((initial?.tags ?? []).join(', '));
  const [values, setValues] = useState<Record<string, string>>(trial ?? {});
  useEffect(() => {
    if (trial) onClearTrial();
  }, [trial, onClearTrial]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const tags = tagText
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  const dirty = !prompt || title !== prompt.title || body !== prompt.body || tags.join('|') !== (prompt.tags ?? []).join('|');
  const variables = useMemo(() => promptVariables(body), [body]);
  const fields = useMemo(
    () => Object.fromEntries(variables.map((v) => [v, Object.hasOwn(values, v) ? values[v]! : ''] as const)),
    [variables, values],
  );
  const filled = useMemo(() => fillPrompt(body, fields), [body, fields]);
  const stats = useMemo(() => textStats(filled), [filled]);
  const missing = variables.filter((v) => !fields[v]?.trim());

  const save = async () => {
    setBusy(true);
    try {
      if (prompt) {
        const saved = await actions.updatePrompt(prompt.id, { title, body, tags });
        setTitle(saved.title);
        setBody(saved.body);
        setTagText((saved.tags ?? []).join(', '));
        setEditing(false);
      } else {
        const created = await actions.createPrompt({ title, body, tags });
        onCreated(created.id, fields);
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
      <div className="ys-prompts__head">
        <Button variant="ghost" size="sm" icon={<ArrowLeft />} onClick={() => navigate({ name: 'prompts' })}>
          All prompts
        </Button>
        {prompt && (
          <div className="ys-button-row">
            <IconButton
              label={prompt.favoritedAt !== undefined ? 'Unstar' : 'Star'}
              icon={<Star fill={prompt.favoritedAt !== undefined ? 'currentColor' : 'none'} />}
              onClick={() => void actions.setPromptFavorite(prompt.id, prompt.favoritedAt === undefined).catch(() => undefined)}
            />
            <IconButton
              label="Duplicate"
              icon={<Files />}
              disabled={dirty}
              onClick={() => start({ title: ('Copy of ' + prompt.title).slice(0, PROMPT_LIMITS.title), body, tags })}
            />
            <IconButton label="Delete" icon={<Trash2 />} onClick={() => setConfirmDelete(true)} />
            {!editing && <History prompt={prompt} restore={p=>{setTitle(p.title);setBody(p.body);setTagText((p.tags??[]).join(', '));setEditing(true)}}/>}
            {!editing && (
              <Button size="sm" icon={<Pencil />} onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
          </div>
        )}
      </div>
      {editing ? (
        <>
          <Input
            label="Name"
            placeholder="Name your prompt"
            value={title}
            maxLength={PROMPT_LIMITS.title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Textarea
            label="Prompt"
            hint="Write {{name}} where something changes each time."
            rows={6}
            maxLength={PROMPT_LIMITS.body}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <Input
            label="Tags"
            placeholder="Separate tags with commas"
            value={tagText}
            onChange={(e) => setTagText(e.target.value)}
          />
          <div className="ys-button-row">
            <Button variant="primary" busy={busy} disabled={!dirty || !title.trim() || !body.trim()} onClick={() => void save()}>
              {prompt ? 'Save changes' : 'Save prompt'}
            </Button>
            {prompt && (
              <Button
                disabled={busy}
                onClick={() => {
                  setTitle(prompt.title);
                  setBody(prompt.body);
                  setTagText((prompt.tags ?? []).join(', '));
                  setEditing(false);
                }}
              >
                Cancel
              </Button>
            )}
          </div>
        </>
      ) : (
        <h2>{prompt?.title}</h2>
      )}
      {body && (
        <section className="ys-prompts__use" aria-label="Use this prompt">
          {!!variables.length && (
            <>
              <div className="ys-prompts__head">
                <h3 className="ys-section__title">Fill in the details</h3>
                <Button size="sm" variant="ghost" disabled={busy || !Object.values(fields).some(Boolean)} onClick={() => setValues({})}>
                  Clear fields
                </Button>
              </div>
              <div className="ys-prompt-fields">
                {variables.map((v) => (
                  <Textarea
                    key={v}
                    label={v}
                    disabled={busy}
                    rows={2}
                    value={fields[v]}
                    onChange={(e) => setValues({ ...values, [v]: e.target.value })}
                  />
                ))}
              </div>
            </>
          )}
          <div className="ys-prompts__preview">
            <div className="ys-prompts__head">
              <strong>Preview</strong>
              {prompt && (
                <Button
                  size="sm"
                  variant="primary"
                  icon={<Copy />}
                  disabled={dirty}
                  onClick={() => void actions.usePrompt(prompt.id, filled).catch(() => undefined)}
                >
                  Copy prompt
                </Button>
              )}
            </div>
            <pre tabIndex={0} aria-label="The finished prompt">
              {filled}
            </pre>
            <span className="ys-muted ys-small" role="status">
              {formatNumber(stats.words)} words, ≈ {formatNumber(stats.tokens)} tokens
              {missing.length ? `. Not filled in: ${missing.join(', ')}` : ''}
              {dirty && prompt ? '. Save your changes to copy.' : ''}
            </span>
          </div>
        </section>
      )}
      {prompt && (
        <>
          <p className="ys-muted ys-small">
            {prompt.lastUsedAt ? `Last used ${relativeTime(prompt.lastUsedAt)}. ` : ''}
            {prompt.source ? (
              <a href={href({ name: 'conversations', id: prompt.source.conversationId, messageId: prompt.source.messageId })}>
                Saved from a conversation
              </a>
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
        </>
      )}
    </div>
  );
}
