import { conversationToMarkdown, roleHeading } from '@yapshelf/core/markdown';
import { PROVIDER_LABELS, type Conversation, type Message } from '@yapshelf/core/schema';
import { formatDateTime, plural, splitBlocks } from '../../ui/format';

function MessageBody({ content }: { content: string }) {
  return (
    <div className="message-body">
      {splitBlocks(content).map((block, i) =>
        block.kind === 'code' ? (
          <pre key={i}>
            {block.lang && <span className="code-lang">{block.lang}</span>}
            <code>{block.code}</code>
          </pre>
        ) : (
          <p key={i}>{block.text}</p>
        ),
      )}
    </div>
  );
}

function MessageView({ conversation, message }: { conversation: Conversation; message: Message }) {
  return (
    <article className={`message message-${message.role}`} data-testid="message">
      <header className="message-head">
        <span className="message-role">{roleHeading(conversation, message.role)}</span>
        {message.model && <span className="faint">{message.model}</span>}
      </header>
      <MessageBody content={message.content} />
    </article>
  );
}

export function Reader(props: {
  conversation: Conversation | null;
  onDelete: (c: Conversation) => void;
  onDownload: (c: Conversation) => void;
  onCopied: (ok: boolean) => void;
}) {
  const { conversation: c, onDelete, onDownload, onCopied } = props;
  if (!c) {
    return (
      <div className="reader reader-empty muted">
        <p>Choose a conversation to read it.</p>
      </div>
    );
  }
  const copy = () =>
    navigator.clipboard.writeText(conversationToMarkdown(c)).then(
      () => onCopied(true),
      () => onCopied(false),
    );
  const dates = [
    c.createdAt ? `Started ${formatDateTime(c.createdAt)}` : null,
    c.updatedAt && c.updatedAt !== c.createdAt ? `updated ${formatDateTime(c.updatedAt)}` : null,
    `saved ${formatDateTime(c.savedAt)}`,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <div className="reader" data-testid="reader">
      <header className="reader-head">
        <div className="reader-title-row">
          <h1 data-testid="reader-title">{c.title}</h1>
        </div>
        <p className="faint">
          <span className={`badge badge-${c.provider}`}>{c.kind === 'clip' ? 'Clip' : PROVIDER_LABELS[c.provider]}</span>{' '}
          {plural(c.messages.length, 'message')}. {dates.charAt(0).toUpperCase() + dates.slice(1)}.
        </p>
        <div className="reader-actions">
          <button type="button" className="btn" onClick={() => onDownload(c)} data-testid="download-md">
            Download Markdown
          </button>
          <button type="button" className="btn" onClick={copy}>
            Copy as Markdown
          </button>
          {c.url && (
            <a className="btn" href={c.url} target="_blank" rel="noopener noreferrer">
              Open original
            </a>
          )}
          <button type="button" className="btn btn-danger" onClick={() => onDelete(c)} data-testid="delete-one">
            Delete
          </button>
        </div>
      </header>
      <div className="messages">
        {c.messages.map((m) => (
          <MessageView key={m.id} conversation={c} message={m} />
        ))}
      </div>
    </div>
  );
}
