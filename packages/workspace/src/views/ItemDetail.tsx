import { Badge, Button, ConfirmDialog, EmptyState, Markdown } from '@yapshelf/ui';
import { Check, CornerDownRight, Pencil, RotateCcw, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TypeBadge } from '../components/common';
import { ItemFormDialog, SupersedeDialog } from '../components/ItemDialogs';
import { OpenAtMessage } from '../components/OpenAtMessage';
import { useActions, useLibrary } from '../context';
import { decisionChain } from '../data/decisions';
import { displayQuote, formatDateTime, ORIGIN_LABELS, REVIEW_LABELS, typeLabel } from '../format';
import { isNote } from '@yapshelf/core/notes';
import { href, itemHref, libraryHref, navigate } from '../router';

export function ItemDetail({ id, onDeleted }: { id: string; onDeleted?: () => void }) {
  const library = useLibrary();
  const actions = useActions();
  const [editing, setEditing] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const item = library.items.find((i) => i.id === id);
  const decisions = useMemo(() => new Map(library.items.filter((i) => i.type === 'decision').map((i) => [i.id, i])), [library.items]);

  if (!item) {
    return (
      <div className="ys-pad">
        <EmptyState title="Item not found" description="It may have been deleted." action={<a href={href({ name: 'knowledge' })}>Back to knowledge</a>} />
      </div>
    );
  }
  const conversation = item.conversationId ? library.conversationsById.get(item.conversationId) : undefined;
  const project = item.projectId ? library.projects.find((p) => p.id === item.projectId) : undefined;
  const chain = item.type === 'decision' ? decisionChain(decisions, item) : [];
  const ignore = () => undefined;

  return (
    <article className="ys-item-detail" aria-labelledby="ys-item-title">
      <header className="ys-item-detail__header">
        <div className="ys-inline">
          <TypeBadge item={item} />
          <Badge tone={item.review === 'suggested' ? 'warn' : item.review === 'rejected' ? 'danger' : 'ok'}>{REVIEW_LABELS[item.review]}</Badge>
          {item.supersededBy ? <Badge>Replaced</Badge> : null}
          {item.status ? <Badge tone={item.status === 'open' ? 'accent' : 'neutral'}>{item.status === 'open' ? 'Open' : 'Done'}</Badge> : null}
        </div>
        <h1 id="ys-item-title" className="ys-item-detail__title">
          {item.title}
        </h1>
        <div className="ys-button-row">
          {item.review !== 'approved' ? (
            <Button size="sm" variant="primary" icon={<Check />} onClick={() => void actions.review([item.id], 'approved').catch(ignore)}>
              Approve
            </Button>
          ) : null}
          {item.review !== 'rejected' ? (
            <Button size="sm" icon={<X />} onClick={() => void actions.review([item.id], 'rejected').catch(ignore)}>
              Reject
            </Button>
          ) : null}
          {isNote(item) && (
            <a className="ys-button ys-button--primary ys-button--sm" href={itemHref(item)}>
              Open in Notes
            </a>
          )}
          <Button size="sm" icon={<Pencil />} onClick={() => setEditing(true)}>
            Edit
          </Button>
          {item.status ? (
            <Button size="sm" icon={item.status === 'open' ? <Check /> : <RotateCcw />} onClick={() => void actions.setStatus(item, item.status === 'open' ? 'done' : 'open').catch(ignore)}>
              {item.status === 'open' ? 'Mark done' : 'Reopen'}
            </Button>
          ) : null}
          {item.type === 'decision' && !item.supersededBy ? (
            <Button size="sm" icon={<CornerDownRight />} onClick={() => setReplacing(true)}>
              Mark as replaced…
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => setDeleting(true)}>
            Delete
          </Button>
        </div>
      </header>

      <div className="ys-item-detail__content">
        <Markdown source={item.content} resolveLink={libraryHref} />
        {item.comment ? (
          <div className="ys-item-detail__comment">
            <h2 className="ys-section__title">Your comment</h2>
            <p>{item.comment}</p>
          </div>
        ) : null}
      </div>

      {chain.length > 1 ? (
        <section className="ys-item-detail__section" aria-labelledby="ys-item-history">
          <h2 id="ys-item-history" className="ys-section__title">
            Decision history
          </h2>
          <ol className="ys-timeline">
            {chain.map((d) => (
              <li key={d.id} className={`ys-timeline__entry${d.supersededBy ? ' is-replaced' : ''}${d.id === item.id ? ' is-current-item' : ''}`}>
                <a href={href({ name: 'knowledge', id: d.id })}>{d.title}</a>
                <span className="ys-small ys-muted">
                  {formatDateTime(d.createdAt)}
                  {d.supersededBy ? ' · replaced' : ' · current'}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="ys-item-detail__section" aria-labelledby="ys-item-provenance">
        <h2 id="ys-item-provenance" className="ys-section__title">
          Where it came from
        </h2>
        <dl className="ys-facts">
          <div>
            <dt>Origin</dt>
            <dd>{ORIGIN_LABELS[item.origin]}</dd>
          </div>
          {item.extractor ? (
            <div>
              <dt>Made by</dt>
              <dd>
                {item.extractor.name} {item.extractor.version}
                {item.extractor.kind !== 'manual' ? ` (${item.extractor.kind})` : ''}
                {item.extractor.model ? `, ${item.extractor.provider ? `${item.extractor.provider} ` : ''}${item.extractor.model}` : ''}
              </dd>
            </div>
          ) : null}
          {item.confidence !== undefined ? (
            <div>
              <dt>Confidence</dt>
              <dd>{Math.round(item.confidence * 100)}%</dd>
            </div>
          ) : null}
          <div>
            <dt>Project</dt>
            <dd>{project ? <a href={href({ name: 'project', id: project.id, tab: 'knowledge' })}>{project.name}</a> : 'None'}</dd>
          </div>
          {item.conversationId ? (
            <div>
              <dt>Conversation</dt>
              <dd>
                {conversation ? (
                  <a href={href({ name: 'conversations', id: conversation.id })}>{conversation.title}</a>
                ) : (
                  'No longer in your library'
                )}
              </dd>
            </div>
          ) : null}
          <div>
            <dt>Created</dt>
            <dd>{formatDateTime(item.createdAt)}</dd>
          </div>
          <div>
            <dt>Updated</dt>
            <dd>{formatDateTime(item.updatedAt)}</dd>
          </div>
        </dl>
        {item.anchor ? (
          <div className="ys-stack-sm">
            <blockquote className="ys-quote">{displayQuote(item.anchor.quote)}</blockquote>
            {item.anchor.sourceStatus === 'unavailable' ? (
              <p className="ys-small ys-warn-text">The source text changed or was deleted. The quote above is what was highlighted.</p>
            ) : conversation && item.anchor.messageId ? (
              <div className="ys-button-row">
                <a className="ys-button ys-button--secondary ys-button--sm" href={href({ name: 'conversations', id: conversation.id, messageId: item.anchor.messageId })}>
                  Jump to message
                </a>
                <OpenAtMessage conversation={conversation} messageId={item.anchor.messageId} />
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <ItemFormDialog open={editing} onClose={() => setEditing(false)} item={item} />
      {item.type === 'decision' ? <SupersedeDialog decision={item} open={replacing} onClose={() => setReplacing(false)} /> : null}
      <ConfirmDialog
        open={deleting}
        title={`Delete this ${typeLabel(item.type).toLowerCase()}?`}
        message={item.supersedes || item.supersededBy ? 'The decision history around it is relinked so nothing else is lost.' : 'This cannot be undone.'}
        confirmLabel="Delete"
        onCancel={() => setDeleting(false)}
        onConfirm={async () => {
          try {
            await actions.deleteItem(item.id);
            setDeleting(false);
            if (onDeleted) onDeleted();
            else navigate({ name: 'knowledge' });
          } catch {
            // Reported in the notice region.
          }
        }}
      />
    </article>
  );
}
