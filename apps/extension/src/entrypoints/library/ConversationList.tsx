import { Fragment } from 'react';
import { PROVIDER_LABELS, type Conversation } from '@yapshelf/core/schema';
import { formatDate, plural } from '../../ui/format';

export interface ListItem {
  conversation: Conversation;
  snippet?: string;
  terms?: string[];
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function Highlight({ text, terms }: { text: string; terms?: string[] }) {
  const words = (terms ?? []).filter((t) => t.length > 1);
  if (words.length === 0) return <>{text}</>;
  const re = new RegExp(`(${words.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(re);
  return (
    <>
      {parts.map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : <Fragment key={i}>{part}</Fragment>))}
    </>
  );
}

export function ConversationList(props: {
  items: ListItem[];
  total: number;
  selectedId: string | null;
  query: string;
  onSelect: (id: string) => void;
  onShowMore: () => void;
}) {
  const { items, total, selectedId, query, onSelect, onShowMore } = props;
  return (
    <div className="list" data-testid="conversation-list">
      <p className="faint list-count" aria-live="polite" data-testid="result-count">
        {query.trim() ? `${plural(total, 'result')}` : plural(total, 'item')}
      </p>
      {items.length === 0 && query.trim() && <p className="muted pad">Nothing matches “{query.trim()}”.</p>}
      <ul>
        {items.map(({ conversation: c, snippet, terms }) => (
          <li key={c.id}>
            <button
              type="button"
              className={`row ${c.id === selectedId ? 'selected' : ''}`}
              aria-current={c.id === selectedId ? 'true' : undefined}
              onClick={() => onSelect(c.id)}
              data-testid="conversation-row"
            >
              <span className="row-title">
                <Highlight text={c.title} terms={terms} />
              </span>
              {snippet && (
                <span className="row-snippet">
                  <Highlight text={snippet} terms={terms} />
                </span>
              )}
              <span className="row-meta">
                <span className={`badge badge-${c.provider}`}>{c.kind === 'clip' ? 'Clip' : PROVIDER_LABELS[c.provider]}</span>
                <span>{formatDate(c.updatedAt ?? c.savedAt)}</span>
                {c.kind === 'conversation' && <span>{plural(c.messages.length, 'message')}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {items.length < total && (
        <button type="button" className="btn btn-block" onClick={onShowMore}>
          Show more
        </button>
      )}
    </div>
  );
}
