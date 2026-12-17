import { overlaps } from '@yapshelf/core/discovery';
import { textStats } from '@yapshelf/core/stats';
import { Button, Input, Select } from '@yapshelf/ui';
import { useMemo, useState } from 'react';
import { useActions, useLibrary } from '../context';
import { href, tools, type Route } from '../router';
import { Branches, Collections } from './StudioEditors';
import { providerLabel } from '../format';

export type StudioRoute = Extract<Route, { name: 'studio' }>;
export function Studio({ route }: { route: StudioRoute }) {
  return (
    <div className="ys-studio ys-stack-lg">
      <nav aria-label="Studio tools">
        {tools.map((tool) => (
          <a key={tool} href={href({ name: 'studio', tool })} aria-current={tool === route.tool ? 'page' : undefined}>
            {tool}
          </a>
        ))}
      </nav>
      <h1>{route.tool}</h1>
      {route.tool === 'Timeline' ? (
        <Timeline />
      ) : route.tool === 'Compare' ? (
        <Compare route={route} />
      ) : route.tool === 'Branches' ? (
        <Branches route={route} />
      ) : route.tool === 'Collections' ? (
        <Collections route={route} />
      ) : (
        <Duplicates />
      )}
    </div>
  );
}

function Timeline() {
  const lib = useLibrary();
  const [text, setText] = useState('');
  const [kind, setKind] = useState('');
  const [project, setProject] = useState('');
  const events = useMemo(() => {
    const ids = new Set(lib.projectConversations.filter((l) => l.projectId === project).map((l) => l.conversationId));
    return [
      ...lib.conversations
        .filter((c) => !project || ids.has(c.id))
        .map((c) => ({
          at: c.createdAt ?? c.savedAt,
          title: c.title,
          body: c.messages[0]?.content ?? '',
          kind: 'Conversation',
          url: href({ name: 'conversations', id: c.id }),
        })),
      ...lib.items
        .filter((i) => i.review === 'approved' && (!project || i.projectId === project || ids.has(i.conversationId ?? '')))
        .map((i) => ({
          at: i.createdAt,
          title: i.title,
          body: i.content,
          kind: i.type === 'decision' ? 'Decision' : 'Knowledge',
          url: href({ name: 'knowledge', id: i.id }),
        })),
      ...lib.memoryRevisions
        .filter((r) => !project || r.projectId === project)
        .map((r) => ({
          at: r.createdAt,
          title: lib.projects.find((p) => p.id === r.projectId)?.name ?? 'Project memory',
          body: r.content,
          kind: 'Memory',
          url: href({ name: 'project', id: r.projectId, tab: 'memory' }),
        })),
      ...(project
        ? []
        : lib.prompts.map((p) => ({
            at: p.createdAt,
            title: p.title,
            kind: 'Prompt',
            body: p.body,
            url: href({ name: 'prompts', id: p.id }),
          }))),
    ].sort((a, b) => b.at - a.at);
  }, [lib, project]);
  const rows = events.filter(
    (r) => (!kind || r.kind === kind) && (r.title + ' ' + r.body).toLowerCase().includes(text.toLowerCase()),
  );
  const [limit, setLimit] = useState(60);
  const month = (at: number) => new Date(at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  return (
    <>
      <div className="ys-button-row">
        <Input
          label="Filter timeline"
          hideLabel
          placeholder="Filter timeline"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Select
          label="Event type"
          hideLabel
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          options={['', 'Conversation', 'Knowledge', 'Decision', 'Memory', 'Prompt'].map((value) => ({
            value,
            label: value || 'All events',
          }))}
        />
        <Select
          label="Timeline project"
          hideLabel
          value={project}
          onChange={(e) => setProject(e.target.value)}
          options={[{ label: 'All projects', value: '' }, ...lib.projects.map((p) => ({ value: p.id, label: p.name }))]}
        />
      </div>
      {!rows.length && <p>No matching events. Save a conversation or adjust the filters.</p>}
      <div className="ys-chronicle">
        {rows.slice(0, limit).map((r, i) => (
          <div key={i}>
            {(!i || month(rows[i - 1]!.at) !== month(r.at)) && <h2>{month(r.at)}</h2>}
            <a href={r.url}>
              <time>{new Date(r.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</time>
              <div>
                <small>{r.kind}</small>
                <strong>{r.title}</strong>
                <span>{r.body.slice(0, 150)}</span>
              </div>
            </a>
          </div>
        ))}
      </div>
      {rows.length > limit && <Button onClick={() => setLimit(limit + 60)}>Show more</Button>}
    </>
  );
}

function Compare({ route }: { route: StudioRoute }) {
  const { conversations } = useLibrary();
  const actions = useActions();
  const options = conversations.filter((c) => c.messages.some((m) => m.role === 'assistant'));
  const [left, setLeft] = useState(route.chat ?? options[0]?.id);
  const [right, setRight] = useState(route.other ?? options.find((c) => c.id !== left)?.id ?? left);
  const [first, setFirst] = useState(route.message);
  const [second, setSecond] = useState<string>();
  if (!options.length) return <p>Save a conversation with an assistant answer to compare responses.</p>;
  return (
    <div className="ys-studio-split">
      {[left, right].map((id, i) => {
        const c = options.find((x) => x.id === id) ?? options[0]!;
        const answers = c.messages.filter((m) => m.role === 'assistant');
        const answer = answers.find((m) => m.id === (i ? second : first)) ?? (i ? answers.at(-1)! : answers[0]!);
        const question = c.messages
          .slice(0, c.messages.indexOf(answer))
          .reverse()
          .find((m) => m.role === 'user');
        const side = i ? 'Right' : 'Left';
        return (
          <section key={side} className="ys-stack">
            <Select
              label={side + ' conversation'}
              value={c.id}
              onChange={(e) => {
                if (i) {
                  setRight(e.target.value);
                  setSecond(undefined);
                } else {
                  setLeft(e.target.value);
                  setFirst(undefined);
                }
              }}
              options={options.map((o) => ({ label: providerLabel(o.provider) + ' · ' + o.title, value: o.id }))}
            />
            <Select
              label={side + ' answer'}
              value={answer.id}
              onChange={(e) => (i ? setSecond : setFirst)(e.target.value)}
              options={answers.map((m, n) => ({ value: m.id, label: n + 1 + '. ' + m.content.slice(0, 75) }))}
            />
            <div className="ys-button-row">
              <a href={href({ name: 'conversations', id: c.id, messageId: answer.id })}>Open source</a>
              <Button size="sm" onClick={() => void actions.copyText(answer.content).catch(() => {})}>
                Copy answer
              </Button>
              <small>{textStats(answer.content).words} words</small>
            </div>
            {question && (
              <details>
                <summary>Original question</summary>
                <pre>{question.content}</pre>
              </details>
            )}
            <pre>{answer.content}</pre>
          </section>
        );
      })}
    </div>
  );
}

function Duplicates() {
  const { prompts, conversations } = useLibrary();
  const pairs = useMemo(
    () => [
      ...overlaps(prompts).map((pair) => ({ ...pair, rows: prompts, kind: 'prompts' as const })),
      ...overlaps(conversations).map((pair) => ({ ...pair, rows: conversations, kind: 'conversations' as const })),
    ],
    [prompts, conversations],
  );
  return (
    <>
      <p>Review overlapping text before removing anything. Your originals stay untouched.</p>
      {!pairs.length && <p>No matching pairs in this library.</p>}
      {pairs.map(({ a, b, score, rows, kind }) => (
        <section key={kind + a + '-' + b} className="ys-stack">
          <strong>
            {Math.round(score * 100)}% text overlap · {kind}
          </strong>
          <div className="ys-studio-split">
            {[rows[a]!, rows[b]!].map((row) => (
              <div key={row.id}>
                <a href={href({ name: kind, id: row.id })}>{row.title}</a>
                <pre>{'body' in row ? row.body : row.messages.map((m) => m.content).join('\n\n')}</pre>
              </div>
            ))}
          </div>
          {kind === 'conversations' && (
            <a href={href({ name: 'studio', tool: 'Compare', chat: rows[a]!.id, other: rows[b]!.id })}>Compare answers</a>
          )}
        </section>
      ))}
    </>
  );
}
