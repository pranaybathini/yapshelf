import { HIGHLIGHT_TYPES, KNOWLEDGE_LABELS, type KnowledgeItem, type KnowledgeType } from '@yapshelf/core/model';
import { PROVIDER_LABELS, type Conversation } from '@yapshelf/core/schema';
import { liveMessageUrl } from '../../adapters/locate';

const QUOTE_PREVIEW = 320;

function preview(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > QUOTE_PREVIEW ? `${t.slice(0, QUOTE_PREVIEW - 1)}…` : t;
}

/** Highlights and other knowledge from one conversation, with jump-to-message. */
export function HighlightsPanel(props: {
  conversation: Conversation;
  items: KnowledgeItem[];
  onJump: (messageId: string) => void;
  onChangeType: (item: KnowledgeItem, type: KnowledgeType) => void;
  onDelete: (item: KnowledgeItem) => void;
}) {
  const { conversation: c, items, onJump, onChangeType, onDelete } = props;
  if (items.length === 0) {
    return (
      <section className="highlights" aria-labelledby="highlights-title" data-testid="highlights">
        <h2 id="highlights-title" className="section-label">
          Highlights
        </h2>
        <p className="faint" style={{ margin: 0 }}>
          None yet. On {PROVIDER_LABELS[c.provider]}, select text in a message and choose Highlight, or right-click and pick Save to
          YapShelf as.
        </p>
      </section>
    );
  }
  return (
    <section className="highlights" aria-labelledby="highlights-title" data-testid="highlights">
      <h2 id="highlights-title" className="section-label">
        Highlights and notes ({items.length})
      </h2>
      <ul>
        {items.map((item) => {
          const messageId = item.anchor?.sourceStatus === 'ok' ? item.anchor.messageId : undefined;
          const types: readonly KnowledgeType[] = (HIGHLIGHT_TYPES as readonly KnowledgeType[]).includes(item.type)
            ? HIGHLIGHT_TYPES
            : [...HIGHLIGHT_TYPES, item.type];
          return (
            <li key={item.id} className={`highlight ${item.supersededBy ? 'highlight-old' : ''}`} data-testid="highlight">
              <div className="highlight-head">
                <span className={`type-badge type-badge-${item.type}`} data-testid="highlight-type">
                  {KNOWLEDGE_LABELS[item.type]}
                </span>
                {item.supersededBy && <span className="faint">Replaced by a newer decision</span>}
                {item.review === 'suggested' && <span className="faint">Suggested</span>}
                {item.anchor?.sourceStatus === 'unavailable' && <span className="faint">Source message no longer in this chat</span>}
              </div>
              <blockquote className="highlight-quote">{preview(item.anchor?.quote ?? item.content)}</blockquote>
              {item.comment && <p className="highlight-comment">{item.comment}</p>}
              <div className="highlight-actions">
                {messageId && (
                  <button type="button" className="btn btn-small" onClick={() => onJump(messageId)} data-testid="jump-to-message">
                    Show in chat
                  </button>
                )}
                {messageId && c.url && c.kind === 'conversation' && (
                  <a className="btn btn-small" href={liveMessageUrl(c.url, messageId)} target="_blank" rel="noopener noreferrer">
                    Open on {PROVIDER_LABELS[c.provider]}
                  </a>
                )}
                <label className="visually-hidden" htmlFor={`type-${item.id}`}>
                  Type
                </label>
                <select
                  id={`type-${item.id}`}
                  value={item.type}
                  onChange={(e) => onChangeType(item, e.target.value as KnowledgeType)}
                  className="select-small"
                >
                  {types.map((t) => (
                    <option key={t} value={t}>
                      {KNOWLEDGE_LABELS[t]}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn btn-small btn-danger" onClick={() => onDelete(item)}>
                  Delete
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
