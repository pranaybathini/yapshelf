import { Badge, Button, ConfirmDialog, IconButton, Markdown, Menu, type MarkSpec } from '@yapshelf/ui';
import { roleHeading } from '@yapshelf/core/markdown';
import type { KnowledgeItem } from '@yapshelf/core/model';
import type { Conversation, Message } from '@yapshelf/core/schema';
import { Copy, Download, ExternalLink, Highlighter, Lightbulb, MoreHorizontal, Trash2 } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AssignMenu } from '../components/AssignMenu';
import { ProjectTag, ProviderAvatar, TypeBadge } from '../components/common';
import { HighlightComposer, type HighlightDraft } from '../components/HighlightComposer';
import { OpenAtMessage } from '../components/OpenAtMessage';
import { useActions, useBackend, useLibrary, useView } from '../context';
import { placeHighlights } from '../data/highlights';
import { passageFromSelection } from '../data/selection';
import { conversationDates, displayQuote, formatDateTime, plural, providerLabel, REVIEW_LABELS } from '../format';
import { href, navigate } from '../router';

const PAGE = 150;

export function Reader({ conversation: c, messageId }: { conversation: Conversation; messageId?: string }) {
  const library = useLibrary();
  const view = useView();
  const actions = useActions();
  const backend = useBackend();
  const transcript = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(PAGE);
  const [draft, setDraft] = useState<HighlightDraft>();
  const [floating, setFloating] = useState<{ top: number; left: number; draft: HighlightDraft }>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [unplaced, setUnplaced] = useState<Record<string, string[]>>({});

  const items = useMemo(() => (library.itemsByConversation.get(c.id) ?? []).filter((i) => i.review !== 'rejected'), [library.itemsByConversation, c.id]);
  const placed = useMemo(() => placeHighlights(c, items), [c, items]);
  const projects = view.projectIdsFor(c.id).map((id) => view.projectsById.get(id)).filter((p) => p !== undefined);
  const notInline = new Set(Object.values(unplaced).flat());

  // Jump to a message from a link (#/conversations/<id>?m=<messageId>).
  const targetIndex = messageId ? c.messages.findIndex((m) => m.id === messageId) : -1;
  const visible = Math.max(shown, targetIndex + 1);
  useEffect(() => {
    if (!messageId) return;
    const el = transcript.current?.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(messageId)}"]`);
    if (!el) return;
    el.scrollIntoView?.({ block: 'start' });
    el.focus({ preventScroll: true });
  }, [messageId, visible]);

  const onReport = useCallback((message: string, missing: string[]) => {
    setUnplaced((prev) => {
      const before = prev[message] ?? [];
      if (before.length === missing.length && before.every((id, i) => id === missing[i])) return prev;
      return { ...prev, [message]: missing };
    });
  }, []);

  const checkSelection = () => {
    const root = transcript.current;
    if (!root) return;
    const sel = window.getSelection();
    const result = passageFromSelection(sel, root);
    if (!result.ok || !sel || sel.rangeCount === 0) {
      setFloating(undefined);
      return;
    }
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    setFloating({
      top: rect.top - 44,
      left: rect.left + rect.width / 2,
      draft: { conversationId: c.id, messageId: result.messageId, passage: result.passage, preview: result.passage },
    });
  };

  const highlightMessage = useCallback(
    (m: Message) => {
      const root = transcript.current;
      const result = root ? passageFromSelection(window.getSelection(), root) : undefined;
      if (result?.ok && result.messageId === m.id) {
        setDraft({ conversationId: c.id, messageId: m.id, passage: result.passage, preview: result.passage });
      } else {
        setDraft({ conversationId: c.id, messageId: m.id, preview: m.content });
      }
    },
    [c.id],
  );
  const openItem = useCallback((id: string) => navigate({ name: 'knowledge', id }), []);
  const copyCode = useCallback((code: string) => actions.copyText(code, 'Code copied').then(() => undefined), [actions]);

  const showItem = (item: KnowledgeItem) => {
    const mark = transcript.current?.querySelector<HTMLElement>(`[data-mark-id="${CSS.escape(item.id)}"]`);
    if (mark) {
      mark.scrollIntoView?.({ block: 'center' });
      mark.focus();
      return;
    }
    const msgId = placed.messageOf.get(item.id);
    if (msgId) navigate({ name: 'conversations', id: c.id, messageId: msgId }, { replace: true });
  };

  return (
    <article className="ys-reader" aria-labelledby="ys-reader-title">
      <header className="ys-reader__header">
        <div className="ys-reader__eyebrow">
          <ProviderAvatar provider={c.provider} />
          <span>
            {providerLabel(c.provider)}
            {c.kind === 'clip' ? ' clip' : ''} · {plural(c.messages.length, 'message')}
          </span>
        </div>
        <h1 id="ys-reader-title" className="ys-reader__title">
          {c.title}
        </h1>
        <p className="ys-reader__dates">{conversationDates(c)}</p>
        <div className="ys-reader__toolbar">
          <div className="ys-reader__projects" aria-label="Projects">
            {projects.map((p) => (
              <ProjectTag key={p.id} project={p} onRemove={() => void actions.unassign(p.id, [c.id]).catch(() => undefined)} />
            ))}
            <AssignMenu conversationId={c.id} />
          </div>
          <div className="ys-button-row">
            {c.url ? (
              <Button size="sm" variant="ghost" icon={<ExternalLink />} onClick={() => backend.openExternal(c.url!)}>
                Open original
              </Button>
            ) : null}
            <Menu
              label="Conversation actions"
              placement="bottom-end"
              items={[
                {
                  id: 'find-knowledge',
                  label: 'Suggest knowledge from this chat',
                  icon: <Lightbulb />,
                  onSelect: () => void actions.findKnowledge([c]).catch(() => undefined),
                },
                { id: 'copy', label: 'Copy as Markdown', icon: <Copy />, onSelect: () => void actions.copyMarkdown(c).catch(() => undefined) },
                { id: 'export', label: 'Export Markdown file', icon: <Download />, onSelect: () => void actions.exportMarkdown(c).catch(() => undefined) },
                { id: 'delete', label: 'Delete…', icon: <Trash2 />, danger: true, separatorBefore: true, onSelect: () => setConfirmDelete(true) },
              ]}
              renderTrigger={(props) => <IconButton {...props} label="More actions" icon={<MoreHorizontal />} size="sm" />}
            />
          </div>
        </div>
      </header>

      <div className="ys-reader__body">
        <div
          ref={transcript}
          className="ys-transcript"
          onMouseUp={checkSelection}
          onKeyUp={(e) => {
            if (e.shiftKey || e.key === 'Shift') checkSelection();
          }}
        >
          {c.messages.slice(0, visible).map((m, i) => (
            <MessageView
              key={m.id}
              conversation={c}
              message={m}
              index={i}
              marks={placed.marksByMessage.get(m.id)}
              whole={placed.wholeMessage.get(m.id)}
              targeted={m.id === messageId}
              onHighlight={highlightMessage}
              onReport={onReport}
              onMarkActivate={openItem}
              onCopyCode={copyCode}
            />
          ))}
          {visible < c.messages.length ? (
            <div className="ys-transcript__more">
              <Button onClick={() => setShown(visible + PAGE)}>
                Show {Math.min(PAGE, c.messages.length - visible)} more of {c.messages.length - visible} remaining
              </Button>
            </div>
          ) : null}
        </div>

        <aside className="ys-reader__aside" aria-labelledby="ys-reader-aside-title">
          <h2 id="ys-reader-aside-title" className="ys-section__title">
            Highlights and knowledge
          </h2>
          <p className="ys-muted ys-small">Select text in a message to highlight it.</p>
          {items.length ? (
            <ul className="ys-hl-list">
              {items
                .filter((i) => !placed.unavailable.includes(i))
                .map((item) => (
                  <li key={item.id} className="ys-hl-item">
                    <span className="ys-inline">
                      <TypeBadge item={item} />
                      {item.review === 'suggested' ? <Badge tone="warn">{REVIEW_LABELS.suggested}</Badge> : null}
                      {item.supersededBy ? <Badge>Replaced</Badge> : null}
                    </span>
                    <a className="ys-hl-item__title" href={href({ name: 'knowledge', id: item.id })}>
                      {item.title}
                    </a>
                    {item.comment ? <p className="ys-hl-item__comment">{item.comment}</p> : null}
                    {notInline.has(item.id) ? <p className="ys-small ys-muted">Could not be marked inline; the message is shown instead.</p> : null}
                    {placed.messageOf.has(item.id) ? (
                      <div className="ys-button-row">
                        <Button size="sm" variant="ghost" onClick={() => showItem(item)}>
                          Show in conversation
                        </Button>
                        <OpenAtMessage conversation={c} messageId={placed.messageOf.get(item.id)!} />
                      </div>
                    ) : null}
                  </li>
                ))}
            </ul>
          ) : (
            <p className="ys-muted ys-small">Nothing highlighted yet.</p>
          )}
          {placed.unavailable.length ? (
            <section className="ys-hl-unavailable" aria-labelledby="ys-hl-unavailable-title">
              <h3 id="ys-hl-unavailable-title" className="ys-section__title">
                Source text changed
              </h3>
              <p className="ys-small ys-muted">
                These came from text that is no longer in this conversation, usually because it was saved again after an edit. They are kept with
                their original quote.
              </p>
              <ul className="ys-hl-list">
                {placed.unavailable.map((item) => (
                  <li key={item.id} className="ys-hl-item">
                    <TypeBadge item={item} />
                    <a className="ys-hl-item__title" href={href({ name: 'knowledge', id: item.id })}>
                      {item.title}
                    </a>
                    <blockquote className="ys-quote ys-quote--small">{displayQuote(item.anchor?.quote ?? item.content)}</blockquote>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>

      {floating ? (
        <div className="ys-floating-action" style={{ top: floating.top, left: floating.left }}>
          <Button
            size="sm"
            variant="primary"
            icon={<Highlighter />}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setDraft(floating.draft);
              setFloating(undefined);
            }}
          >
            Highlight
          </Button>
        </div>
      ) : null}

      <HighlightComposer draft={draft} onClose={() => setDraft(undefined)} />
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this conversation?"
        message="It is removed from your library and its projects. Highlights and knowledge from it are kept, marked as having no source."
        confirmLabel="Delete conversation"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          try {
            await actions.deleteConversations([c.id]);
            setConfirmDelete(false);
            navigate({ name: 'conversations' });
          } catch {
            // Reported in the notice region.
          }
        }}
      />
    </article>
  );
}

interface MessageViewProps {
  conversation: Conversation;
  message: Message;
  index: number;
  marks: MarkSpec[] | undefined;
  whole: KnowledgeItem[] | undefined;
  targeted: boolean;
  onHighlight: (m: Message) => void;
  onReport: (messageId: string, missing: string[]) => void;
  onMarkActivate: (id: string) => void;
  onCopyCode: (code: string) => Promise<void>;
}

const MessageView = memo(function MessageView({
  conversation,
  message: m,
  index,
  marks,
  whole,
  targeted,
  onHighlight,
  onReport,
  onMarkActivate,
  onCopyCode,
}: MessageViewProps) {
  const headingId = `ys-msg-${index}`;
  const onPlaced = useCallback(
    (ids: Set<string>) => onReport(m.id, (marks ?? []).filter((s) => !ids.has(s.id)).map((s) => s.id)),
    [m.id, marks, onReport],
  );
  return (
    <section
      className={`ys-message ys-message--${m.role}${targeted ? ' is-targeted' : ''}${whole?.length ? ` is-highlighted ys-tone-${whole[0]!.type}` : ''}`}
      data-message-id={m.id}
      aria-labelledby={headingId}
      tabIndex={-1}
    >
      <header className="ys-message__header">
        <h2 id={headingId} className="ys-message__role">
          {roleHeading(conversation, m.role)}
        </h2>
        {m.model ? <span className="ys-message__model">{m.model}</span> : null}
        {m.createdAt ? <time className="ys-message__time" dateTime={new Date(m.createdAt).toISOString()}>{formatDateTime(m.createdAt)}</time> : null}
        {whole?.map((item) => (
          <a key={item.id} href={href({ name: 'knowledge', id: item.id })} className="ys-message__badge">
            <TypeBadge item={item} />
          </a>
        ))}
        <IconButton className="ys-message__action" size="sm" label="Highlight this message or the selected text" icon={<Highlighter />} onClick={() => onHighlight(m)} />
      </header>
      <Markdown source={m.content} marks={marks} onMarksPlaced={marks?.length ? onPlaced : undefined} onMarkActivate={onMarkActivate} onCopyCode={onCopyCode} />
    </section>
  );
});
