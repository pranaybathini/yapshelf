import { overlaps } from '@yapshelf/core/discovery';
import { textStats } from '@yapshelf/core/stats';
import { Button, Select } from '@yapshelf/ui';
import { useMemo, useState } from 'react';
import { useActions, useLibrary } from '../context';
import { href, tools, type Route } from '../router';
import { Branches, Collections } from './StudioEditors';
import { Timeline } from './timeline/Timeline';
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
