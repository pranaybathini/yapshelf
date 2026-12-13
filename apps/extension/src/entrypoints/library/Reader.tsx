import { useEffect, useRef } from 'react';
import { conversationToMarkdown, roleHeading } from '@yapshelf/core/markdown';
import type { KnowledgeItem, KnowledgeType, Project } from '@yapshelf/core/model';
import { PROVIDER_LABELS, type Conversation, type Message } from '@yapshelf/core/schema';
import { formatDateTime, plural, splitBlocks } from '../../ui/format';
import { HighlightsPanel } from './HighlightsPanel';

/** DOM id of a message in the reader. */
export function messageDomId(messageId: string): string {
  return `message-${encodeURIComponent(messageId)}`;
}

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

function MessageView({ conversation, message, highlights }: { conversation: Conversation; message: Message; highlights: number }) {
  return (
    <article
      id={messageDomId(message.id)}
      className={`message message-${message.role}`}
      data-testid="message"
      data-message-id={message.id}
      tabIndex={-1}
    >
      <header className="message-head">
        <span className="message-role">{roleHeading(conversation, message.role)}</span>
        <span className="faint">
          {highlights > 0 && <span className="message-marks">{plural(highlights, 'highlight')}</span>}
          {message.model}
        </span>
      </header>
      <MessageBody content={message.content} />
    </article>
  );
}

/** Scrolls to a message and shows a brief focus ring. */
function useFocusMessage(focus: { messageId: string; key: number } | null) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (!focus) return;
    const el = document.getElementById(messageDomId(focus.messageId));
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    el.focus({ preventScroll: true });
    el.classList.add('message-focus');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => el.classList.remove('message-focus'), 2_000);
    return () => clearTimeout(timer.current);
  }, [focus]);
}

export function Reader(props: {
  conversation: Conversation | null;
  items: KnowledgeItem[];
  projects: Project[];
  projectIds: string[];
  focus: { messageId: string; key: number } | null;
  onDelete: (c: Conversation) => void;
  onDownload: (c: Conversation) => void;
  onCopied: (ok: boolean) => void;
  onToggleProject: (projectId: string, on: boolean) => void;
  onJump: (messageId: string) => void;
  onChangeItemType: (item: KnowledgeItem, type: KnowledgeType) => void;
  onDeleteItem: (item: KnowledgeItem) => void;
}) {
  const { conversation: c, items, projects, projectIds, focus, onDelete, onDownload, onCopied, onToggleProject, onJump } = props;
  useFocusMessage(c ? focus : null);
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
  const assigned = new Set(projectIds);
  const perMessage = new Map<string, number>();
  for (const item of items) {
    const id = item.anchor?.sourceStatus === 'ok' ? item.anchor.messageId : undefined;
    if (id && !item.supersededBy) perMessage.set(id, (perMessage.get(id) ?? 0) + 1);
  }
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
        {projects.length > 0 && (
          <div className="stack-tight reader-projects">
            <h2 className="section-label" id="reader-projects">
              Projects
            </h2>
            <ul className="chips" aria-labelledby="reader-projects">
              {projects.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className="chip"
                    aria-pressed={assigned.has(p.id)}
                    onClick={() => onToggleProject(p.id, !assigned.has(p.id))}
                    data-testid="reader-project-chip"
                  >
                    {assigned.has(p.id) && <span aria-hidden="true">✓ </span>}
                    {p.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <HighlightsPanel
          conversation={c}
          items={items}
          onJump={onJump}
          onChangeType={props.onChangeItemType}
          onDelete={props.onDeleteItem}
        />
      </header>
      <div className="messages">
        {c.messages.map((m) => (
          <MessageView key={m.id} conversation={c} message={m} highlights={perMessage.get(m.id) ?? 0} />
        ))}
      </div>
    </div>
  );
}
