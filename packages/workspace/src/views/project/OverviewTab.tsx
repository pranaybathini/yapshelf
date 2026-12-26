import { LocalSummary } from '../../components/LocalSummary';
import { recap } from '@yapshelf/core/knowledge/answers';
import {Handoff} from '../../components/Handoff';
import {relevantDecisions} from '@yapshelf/core/discovery';
import {snapshotOf} from '../../data/store';
import { Markdown } from '@yapshelf/ui';
import type { Project } from '@yapshelf/core/model';
import { ProviderAvatar, Section, TypeBadge } from '../../components/common';
import { useLibrary, useView } from '../../context';
import { currentDecisions } from '../../data/decisions';
import { formatNumber, relativeTime } from '../../format';
import { href } from '../../router';

export function OverviewTab({ project }: { project: Project }) {
  const library = useLibrary();
  const view = useView();
  const items = view.itemsFor(project.id).filter((i) => i.review === 'approved' && !i.supersededBy);
  const conversations = view
    .conversationIdsFor(project.id)
    .map((id) => library.conversationsById.get(id))
    .filter((c) => c !== undefined)
    .sort((a, b) => (b.updatedAt ?? b.savedAt) - (a.updatedAt ?? a.savedAt));
  const decisions = currentDecisions(items);
  const open = items.filter((i) => (i.type === 'question' || i.type === 'task') && i.status === 'open');
  const related=relevantDecisions(snapshotOf(library),project.id);
  const waiting = view.itemsFor(project.id).filter((i) => i.review === 'suggested').length;

  return (
    <div className="ys-stack-lg">
      <dl className="ys-stats">
        <div>
          <dt>Conversations</dt>
          <dd>{formatNumber(conversations.length)}</dd>
        </div>
        <div>
          <dt>Current decisions</dt>
          <dd>{formatNumber(decisions.length)}</dd>
        </div>
        <div>
          <dt>Open questions and tasks</dt>
          <dd>{formatNumber(open.length)}</dd>
        </div>
        <div>
          <dt>Waiting for review</dt>
          <dd>{formatNumber(waiting)}</dd>
        </div>
      </dl>
      {conversations.length > 0 && <details className="ys-stack">
        <summary>Project recap · up to five recent chats</summary>
        {conversations.slice(0,5).map(c => <div key={c.id}>
          <a href={href({name:'conversations',id:c.id})}>{c.title}</a>
          <p>{recap(c).at(-1)?.text}</p>
        </div>)}
        <LocalSummary key={project.id} chats={conversations.slice(0,5)}/>
      </details>}
      <Handoff projectId={project.id}/>

      <div className="ys-two-col">
        <Section title="Memory" actions={<a href={href({ name: 'project', id: project.id, tab: 'memory' })}>{project.memory ? 'Edit' : 'Write'}</a>}>
          {project.memory?.trim() ? (
            <div className="ys-memory-preview">
              <Markdown source={project.memory} />
            </div>
          ) : (
            <p className="ys-muted">No memory yet. Memory is a short living summary of the project that you can hand to any AI.</p>
          )}
        </Section>
        <div className="ys-stack-lg">
          <Section title="Current decisions" actions={decisions.length ? <a href={href({ name: 'project', id: project.id, tab: 'decisions' })}>All</a> : undefined}>
            {decisions.length ? (
              <ul className="ys-list ys-list--compact">
                {decisions.slice(0, 5).map(({ item }) => (
                  <li key={item.id}>
                    <a className="ys-list__row" href={href({ name: 'knowledge', id: item.id })}>
                      <TypeBadge item={item} />
                      <span className="ys-list__title">{item.title}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ys-muted">No decisions recorded.</p>
            )}
          </Section>
          {!!related.length && <Section title="Related decisions from outside this project">
            {related.map(({item,shared})=><a className="ys-studio-row" key={item.id} href={href({name:'knowledge',id:item.id})}><strong>{item.title}</strong><small>Shared topics · {shared.slice(0,4).join(', ')}</small></a>)}
          </Section>}
          <Section title="Recent conversations">
            {conversations.length ? (
              <ul className="ys-list ys-list--compact">
                {conversations.slice(0, 5).map((c) => (
                  <li key={c.id}>
                    <a className="ys-list__row" href={href({ name: 'conversations', id: c.id })}>
                      <ProviderAvatar provider={c.provider} />
                      <span className="ys-list__title">{c.title}</span>
                      <span className="ys-list__meta">{relativeTime(c.updatedAt ?? c.savedAt)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ys-muted">
                No conversations yet. <a href={href({ name: 'project', id: project.id, tab: 'conversations' })}>Add some</a>.
              </p>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
