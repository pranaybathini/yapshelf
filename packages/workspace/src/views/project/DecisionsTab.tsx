import { findPossibleConflicts } from '@yapshelf/core/knowledge/decisions';
import { Button, EmptyState, Markdown } from '@yapshelf/ui';
import type { KnowledgeItem, Project } from '@yapshelf/core/model';
import { CornerDownRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { ItemFormDialog, SupersedeDialog } from '../../components/ItemDialogs';
import { useView } from '../../context';
import { currentDecisions } from '../../data/decisions';
import { formatDate } from '../../format';
import { href } from '../../router';

export function DecisionsTab({ project }: { project: Project }) {
  const view = useView();
  const [replacing, setReplacing] = useState<KnowledgeItem>();
  const [creating, setCreating] = useState(false);
  const items = view.itemsFor(project.id);
  const entries = currentDecisions(items);
  const conflicts = findPossibleConflicts(items.filter(i => i.review === 'approved').map(i => ({...i,projectId:project.id})));

  return (
    <div className="ys-stack">
      <div className="ys-inline ys-inline--between">
        <p className="ys-muted">Current decisions, newest first. Replaced decisions stay in each one’s history.</p>
        <Button icon={<Plus />} onClick={() => setCreating(true)}>
          Record a decision
        </Button>
      </div>
      {conflicts.length > 0 && (
        <details className="ys-stack">
          <summary>Possible conflicts between approved decisions ({conflicts.length})</summary>
          <ul>
            {conflicts.map(({ a, b, reason }) => (
              <li key={JSON.stringify([a.id,b.id])}>
                <a href={href({name:'knowledge',id:a.id})}>{a.title}</a> and{' '}
                <a href={href({name:'knowledge',id:b.id})}>{b.title}</a>
                <p className="ys-small">{reason}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
      {entries.length ? (
        <ol className="ys-decisions">
          {entries.map(({ item, history }) => (
            <li key={item.id} className="ys-decision">
              <div className="ys-decision__head">
                <a className="ys-decision__title" href={href({ name: 'knowledge', id: item.id })}>
                  {item.title}
                </a>
                <span className="ys-small ys-muted">{formatDate(item.createdAt)}</span>
              </div>
              {item.content.trim() !== item.title.trim() ? <Markdown className="ys-decision__body" source={item.content} /> : null}
              {item.review === 'suggested' ? <p className="ys-small ys-warn-text">Suggested, not yet approved.</p> : null}
              {history.length > 1 ? (
                <details className="ys-decision__history">
                  <summary>Replaced {history.length - 1 === 1 ? 'one earlier decision' : `${history.length - 1} earlier decisions`}</summary>
                  <ol className="ys-timeline">
                    {history.slice(0, -1).reverse().map((d) => (
                      <li key={d.id} className="ys-timeline__entry is-replaced">
                        <a href={href({ name: 'knowledge', id: d.id })}>{d.title}</a>
                        <span className="ys-small ys-muted">{formatDate(d.createdAt)}</span>
                      </li>
                    ))}
                  </ol>
                </details>
              ) : null}
              <div>
                <Button size="sm" variant="ghost" icon={<CornerDownRight />} onClick={() => setReplacing(item)}>
                  Mark as replaced…
                </Button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState level={3} title="No decisions yet" description="Highlight a decision in a conversation or record one here." />
      )}
      {replacing ? <SupersedeDialog decision={replacing} open onClose={() => setReplacing(undefined)} /> : null}
      <ItemFormDialog open={creating} onClose={() => setCreating(false)} defaults={{ projectId: project.id, type: 'decision' }} />
    </div>
  );
}
