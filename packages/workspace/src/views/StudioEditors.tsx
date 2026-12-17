import { saveBranch, saveWorkflow, type Branch, type Workflow } from '@yapshelf/core/studio';
import { fillPrompt, promptVariables } from '@yapshelf/core/model';
import { Button, Input, Textarea, Select, ConfirmDialog } from '@yapshelf/ui';
import { useState } from 'react';
import { useActions, useLibrary } from '../context';
import { href, navigate } from '../router';
import { useStudioRows } from '../components/StudioData';
import type { StudioRoute } from './Studio';

type Store = ReturnType<typeof useStudioRows>;
function DeleteEntry({ remove }: { remove: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(true)}>
        Delete
      </Button>
      <ConfirmDialog
        open={open}
        title="Delete this entry?"
        message="This cannot be undone. Original chats and prompts will stay in your library."
        confirmLabel="Delete"
        onCancel={() => setOpen(false)}
        onConfirm={remove}
      />
    </>
  );
}

export function Branches({ route }: { route: StudioRoute }) {
  const store = useStudioRows();
  const rows = store.data?.branches;
  if (store.failed) return <p role="alert">Could not load branches. Reopen the library to try again.</p>;
  if (!rows) return <p role="status">Opening branches…</p>;
  const existing = rows.find((b) => b.id === route.id);
  if (existing || route.chat)
    return (
      <BranchEditor
        store={store}
        branch={
          existing ?? {
            id: '',
            conversationId: route.chat!,
            messageId: route.message ?? '',
            title: '',
            turns: [{ role: 'user', content: '' }],
            at: 0,
          }
        }
        saved={!!existing}
      />
    );
  return (
    <>
      <p>Choose “Branch from here” on a message to write a different continuation. You write both sides locally.</p>
      <a href={href({ name: 'conversations' })}>Choose a conversation</a>
      {rows.map((b) => (
        <a key={b.id} className="ys-studio-row" href={href({ name: 'studio', tool: 'Branches', id: b.id })}>
          {b.title}
          <small>
            {b.turns.length} turns · {new Date(b.at).toLocaleString()}
          </small>
        </a>
      ))}
    </>
  );
}

function BranchEditor({ branch, saved, store }: { branch: Branch; saved: boolean; store: Store }) {
  const [draft, set] = useState(branch);
  const actions = useActions();
  const chat = useLibrary().conversationsById.get(branch.conversationId);
  const end = chat?.messages.findIndex((m) => m.id === branch.messageId) ?? -1;
  if (!chat || end === -1) return <p>Source message unavailable.</p>;
  const prefix = chat.messages.slice(0, end + 1);
  const text = (turns: readonly { role: string; content: string }[]) => turns.map((t) => t.role + '\n' + t.content).join('\n\n');
  const back = () => navigate({ name: 'studio', tool: 'Branches' });
  const valid = draft.title.trim() && draft.turns.every((t) => t.content.trim());
  return (
    <>
      <a href={href({ name: 'conversations', id: chat.id, messageId: branch.messageId })}>From {chat.title}</a>
      <details>
        <summary>Original conversation through message {end + 1}</summary>
        <pre>{text(prefix)}</pre>
      </details>
      <p>Write a new path locally. No model is called. The original stays intact.</p>
      <Input maxLength={500} label="Branch name" value={draft.title} onChange={(e) => set({ ...draft, title: e.target.value })} />
      {draft.turns.map((turn, i) => (
        <div key={i} className="ys-stack">
          <div className="ys-button-row">
            <Select
              label={'Speaker ' + (i + 1)}
              hideLabel
              options={[
                { value: 'user', label: 'You' },
                { value: 'assistant', label: 'Assistant draft' },
              ]}
              value={turn.role}
              onChange={(e) =>
                set({
                  ...draft,
                  turns: draft.turns.map((t, j) =>
                    j === i ? { ...t, role: e.target.value === 'user' ? 'user' : 'assistant' } : t,
                  ),
                })
              }
            />
            {draft.turns.length > 1 && (
              <Button size="sm" onClick={() => set({ ...draft, turns: draft.turns.filter((_, j) => j !== i) })}>
                Remove turn
              </Button>
            )}
          </div>
          <Textarea
            label={'Turn ' + (i + 1)}
            rows={4}
            value={turn.content}
            onChange={(e) =>
              set({ ...draft, turns: draft.turns.map((t, j) => (j === i ? { ...t, content: e.target.value } : t)) })
            }
          />
        </div>
      ))}
      <div className="ys-button-row">
        <Button
          variant="primary"
          disabled={!valid}
          onClick={() =>
            void store.write(
              saveBranch(store.db, { ...draft, id: draft.id || crypto.randomUUID(), at: Date.now() }),
              'Branch saved',
              back,
            )
          }
        >
          Save branch
        </Button>
        <Button
          onClick={() =>
            set({
              ...draft,
              turns: [...draft.turns, { role: draft.turns.at(-1)?.role === 'user' ? 'assistant' : 'user', content: '' }],
            })
          }
        >
          Add turn
        </Button>
        <Button disabled={!valid} onClick={() => void actions.copyText(text([...prefix, ...draft.turns])).catch(() => {})}>
          Copy full branch
        </Button>
        {saved && <DeleteEntry remove={() => void store.write(store.db.branches.delete(branch.id), 'Branch deleted', back)} />}
      </div>
    </>
  );
}

export function Collections({ route }: { route: StudioRoute }) {
  const store = useStudioRows();
  const { prompts } = useLibrary();
  const rows = store.data?.flows;
  if (!prompts.length) return <a href={href({ name: 'prompts' })}>Save a prompt to start a collection</a>;
  if (store.failed) return <p role="alert">Could not load collections. Reopen the library to try again.</p>;
  if (!rows) return <p>Loading collections…</p>;
  const existing = rows.find((f) => f.id === route.id);
  return (
    <>
      <p>Arrange prompts into a sequence. Fill shared fields once and copy each step as you go.</p>
      <div className="ys-button-row">
        <a href={href({ name: 'studio', tool: 'Collections' })}>New collection</a>
        {rows.map((f) => (
          <a key={f.id} href={href({ name: 'studio', tool: 'Collections', id: f.id })}>
            {f.title} ({f.steps.length})
          </a>
        ))}
      </div>
      <CollectionEditor key={existing?.id ?? 'new'} flow={existing} store={store} />
    </>
  );
}
function CollectionEditor({ flow, store }: { flow?: Workflow; store: Store }) {
  const { prompts } = useLibrary();
  const actions = useActions();
  const [title, setTitle] = useState(flow?.title ?? '');
  const [steps, setSteps] = useState(flow?.steps ?? []);
  const [pick, setPick] = useState(prompts[0]!.id);
  const [values, setValues] = useState(new Map<string, string>());
  const [pos, setPos] = useState(0);
  const rows = steps.flatMap((id) => prompts.filter((p) => p.id === id));
  const names = Array.from(new Set(rows.flatMap((p) => promptVariables(p.body))));
  const current = rows[pos];
  const rendered = rows.map((p) => fillPrompt(p.body, Object.fromEntries(names.map((n) => [n, values.get(n) ?? '']))));
  const dirty = !flow || title !== flow.title || steps.join() !== flow.steps.join();
  return (
    <>
      <Input maxLength={500} label="Collection name" value={title} onChange={(e) => setTitle(e.target.value)} />
      <div className="ys-button-row">
        <Select
          label="Choose prompt"
          hideLabel
          value={pick}
          options={prompts.map((p) => ({ label: p.title, value: p.id }))}
          onChange={(e) => setPick(e.target.value)}
        />
        <Button onClick={() => setSteps([...steps, pick])}>Add step</Button>
      </div>
      <ol>
        {rows.map((p, i) => (
          <li key={i}>
            <div className="ys-button-row">
              <a href={href({ name: 'prompts', id: p.id })}>{p.title}</a>
              <Button
                size="sm"
                disabled={!i}
                onClick={() => {
                  const next = [...steps];
                  next.splice(i, 1);
                  next.splice(i - 1, 0, p.id);
                  setSteps(next);
                  setPos(0);
                }}
              >
                Move up
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSteps(steps.filter((_, j) => j !== i));
                  setPos(0);
                }}
              >
                Remove
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <div className="ys-button-row">
        <Button
          variant="primary"
          disabled={!dirty || !title.trim() || !rows.length}
          onClick={() => {
            const id = flow?.id ?? crypto.randomUUID();
            void store.write(saveWorkflow(store.db, { id, title, steps }), 'Collection saved', () =>
              navigate({ name: 'studio', tool: 'Collections', id }),
            );
          }}
        >
          Save collection
        </Button>
        {flow && (
          <DeleteEntry
            remove={() =>
              void store.write(store.db.workflows.delete(flow.id), 'Collection deleted', () =>
                navigate({ name: 'studio', tool: 'Collections' }),
              )
            }
          />
        )}
      </div>
      {current && (
        <section className="ys-stack">
          {names.map((n) => (
            <Textarea
              key={n}
              label={n}
              value={values.get(n) ?? ''}
              onChange={(e) => setValues(new Map(values).set(n, e.target.value))}
            />
          ))}
          <h2>
            Step {pos + 1} of {rows.length} · {current.title}
          </h2>
          <pre>{rendered[pos]}</pre>
          <div className="ys-button-row">
            <Button disabled={!pos} onClick={() => setPos(pos - 1)}>
              Previous
            </Button>
            <Button onClick={() => void actions.usePrompt(current.id, rendered[pos]!).catch(() => {})}>Copy step</Button>
            <Button disabled={pos >= rows.length - 1} onClick={() => setPos(pos + 1)}>
              Next step
            </Button>
            <Button onClick={() => void actions.copyText(rendered.join('\n\n---\n\n')).catch(() => {})}>Copy all</Button>
          </div>
        </section>
      )}
    </>
  );
}
