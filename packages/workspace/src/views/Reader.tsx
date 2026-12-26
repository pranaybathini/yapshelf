import { LocalSummary } from '../components/LocalSummary';
import { textStats } from '@yapshelf/core/stats';
import { recap } from '@yapshelf/core/knowledge/answers';
import {RecoveryButton} from '../components/Recovery';
import { Button, ConfirmDialog, IconButton, Markdown, Menu, type MarkSpec } from '@yapshelf/ui';
import { roleHeading } from '@yapshelf/core/markdown';
import { imageLinks, isImageType, isWebPicture } from '@yapshelf/core/images';
import { deriveTitle, PROMPT_LIMITS, type KnowledgeItem } from '@yapshelf/core/model';
import type { Conversation, Message } from '@yapshelf/core/schema';
import { GitBranch, Columns2, ArrowLeft, BookText, Bookmark, ChevronDown, ChevronUp, Copy, Download, ExternalLink, Highlighter, Lightbulb, MessagesSquare, MoreHorizontal, NotebookPen, PanelRightClose, PanelRightOpen, Search, Star, Trash2, X } from 'lucide-react';
import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BriefButton } from '../components/PassageBrief';
import { AssignMenu } from '../components/AssignMenu';
import { ProjectTag, SourceSpine, TypeBadge } from '../components/common';
import { HighlightComposer, type HighlightDraft } from '../components/HighlightComposer';
import { ReaderPanel } from '../components/ReaderPanel';
import { useActions, useBackend, useLibrary, useView } from '../context';
import { placeHighlights } from '../data/highlights';
import { useKept } from '../data/kept';
import { noteOpened } from '../data/local-state';
import { passageFromSelection } from '../data/selection';
import { conversationDates, formatDateTime, plural, providerLabel } from '../format';
import { href, navigate } from '../router';
import { useAppearance, type ReadingMode } from '../theme';

const PAGE = 150;

/** Pictures kept on this device for the open chat, by their link, as `blob:` addresses. */
const StoredImages = createContext<Readonly<Record<string, string>>>({});

/** The chat's kept pictures as object URLs, revoked when the chat changes; null until they were read. */
function useStoredImages(c: Conversation, version: number): Record<string, string> | null {
  const backend = useBackend();
  // The result is tagged with the chat it belongs to, so a stale one is never shown for another chat.
  const [loaded, setLoaded] = useState<{ messages: unknown; urls: Record<string, string> }>({ messages: null, urls: {} });
  useEffect(() => {
    const getImage = backend.getImage;
    const links = getImage ? imageLinks(c.messages) : [];
    if (!getImage || links.length === 0) return;
    let cancelled = false;
    const made: string[] = [];
    void (async () => {
      const found: Record<string, string> = {};
      for (const url of links) {
        const image = await getImage(c.id, url).catch(() => null);
        if (cancelled) return;
        if (image && isImageType(image.type)) {
          const objectUrl = URL.createObjectURL(new Blob([image.bytes as BlobPart], { type: image.type }));
          made.push(objectUrl);
          found[url] = objectUrl;
        }
      }
      if (!cancelled) setLoaded({ messages: c.messages, urls: found });
    })();
    return () => {
      cancelled = true;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [backend, c.id, c.messages, version]);
  return loaded.messages === c.messages ? loaded.urls : null;
}

const NO_IMAGES: Record<string, string> = {};

/** Offers to download the web pictures of an answer that are not on this device. Nothing is fetched before the click. */
function MissingPictures({ conversation, stored, onLoaded }: { conversation: Conversation; stored: Readonly<Record<string, string>>; onLoaded: () => void }) {
  const backend = useBackend();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const missing = useMemo(() => imageLinks(conversation.messages).filter((url) => isWebPicture(url) && !stored[url]).length, [conversation.messages, stored]);
  if (!missing) return null;
  const load = async () => {
    setBusy(true);
    setProblem(undefined);
    // Called first thing in the click: the browser may have to ask for access.
    const result = await backend.loadPictures!(conversation).catch(() => ({ loaded: 0, failed: missing }));
    setBusy(false);
    if (!result) return setProblem('Access was not allowed so nothing was downloaded.');
    if (result.failed) setProblem(`${plural(result.failed, 'picture')} could not be downloaded. Save the chat again from its page to refresh the links.`);
    if (result.loaded) onLoaded();
  };
  return (
    <div className="ys-reader__pictures">
      <p role="status">
        {missing === 1 ? '1 picture is' : `${missing} pictures are`} not stored on this device.{problem ? ` ${problem}` : ''}
      </p>
      <Button size="sm" disabled={busy} onClick={() => void load()}>
        {busy ? 'Loading…' : 'Load pictures'}
      </Button>
    </div>
  );
}
/** Messages longer than this start collapsed, so one huge paste does not bury the chat. */
export const LONG_MESSAGE = 1600;

/** Indexes of messages whose text contains every word of the query (case-insensitive). */
export function findMessages(messages: readonly Message[], query: string): number[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits: number[] = [];
  messages.forEach((m, i) => {
    const hay = m.content.toLowerCase();
    if (words.every((w) => hay.includes(w))) hits.push(i);
  });
  return hits;
}

/** True while the window is at least this wide; used to decide whether the panel fits beside the conversation. */
function useWide(query = '(min-width: 961px)'): boolean {
  const [wide, setWide] = useState(() => (typeof matchMedia === 'function' ? matchMedia(query).matches : true));
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const m = matchMedia(query);
    const on = () => setWide(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return wide;
}

export function Reader({ conversation: c, messageId }: { conversation: Conversation; messageId?: string }) {
  const library = useLibrary();
  const view = useView();
  const actions = useActions();
  const backend = useBackend();
  const [picturesVersion, setPicturesVersion] = useState(0);
  const storedImages = useStoredImages(c, picturesVersion);
  const kept = useKept();
  const [appearance, setAppearance] = useAppearance();
  const wide = useWide();
  const transcript = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(PAGE);
  const [draft, setDraft] = useState<HighlightDraft>();
  const [floating, setFloating] = useState<{ top: number; left: number; draft: HighlightDraft }>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [unplaced, setUnplaced] = useState<Record<string, string[]>>({});
  const panel = useRef<HTMLElement>(null);
  const panelOpen = wide ? appearance.contextPanel : appearance.stackedPanel;
  const [mode, setMode] = useState<ReadingMode>(appearance.readingMode);
  const [find, setFind] = useState('');
  const [cursor, setCursor] = useState(0);
  const matches = useMemo(() => findMessages(c.messages, find), [c.messages, find]);
  const current = matches.length ? matches[((cursor % matches.length) + matches.length) % matches.length] : undefined;
  const matchSet = useMemo(() => new Set(matches), [matches]);
  const togglePanel = () => {
    if (wide) setAppearance({ contextPanel: !panelOpen });
    else setAppearance({ stackedPanel: !panelOpen });
    if (!panelOpen && !wide) {
      requestAnimationFrame(() => panel.current?.scrollIntoView?.({ block: 'start' }));
    }
  };
  const clean = mode === 'clean';

  useEffect(() => noteOpened(c.id, Date.now(), messageId), [c.id, messageId]);

  useEffect(() => {
    const root = transcript.current;
    const pane = root?.closest('.ys-desk-content');
    if (!root || !pane) return;
    const rememberVisible = () => {
      const bounds = root.getBoundingClientRect();
      const frame = pane.getBoundingClientRect();
      const x = bounds.left + bounds.width / 2;
      const y = Math.max(bounds.top + 1, frame.top + frame.height * 0.35);
      const message = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-message-id]');
      if (message?.dataset.messageId && root.contains(message)) noteOpened(c.id, Date.now(), message.dataset.messageId);
    };
    pane.addEventListener('scrollend', rememberVisible);
    return () => pane.removeEventListener('scrollend', rememberVisible);
  }, [c.id]);

  const items = useMemo(() => (library.itemsByConversation.get(c.id) ?? []).filter((i) => i.review !== 'rejected'), [library.itemsByConversation, c.id]);
  const placed = useMemo(() => placeHighlights(c, items), [c, items]);
  const projects = view.projectIdsFor(c.id).map((id) => view.projectsById.get(id)).filter((p) => p !== undefined);
  const notInline = new Set(Object.values(unplaced).flat());
  const favorite = kept.isFavorite(c.id);
  const bookmarkedIds = useMemo(() => new Set((library.meta.get(c.id)?.bookmarks ?? []).map((b) => b.messageId)), [library.meta, c.id]);
  const savePrompt = useCallback(
    (m: Message) =>
      void actions
        .createPrompt({ title: deriveTitle(m.content), body: m.content.slice(0, PROMPT_LIMITS.body), source: { conversationId: c.id, messageId: m.id } })
        .catch(() => undefined),
    [actions, c.id],
  );
  const toggleBookmark = useCallback((m: Message) => void actions.toggleBookmark(c.id, m.id).catch(() => undefined), [actions, c.id]);

  // Jump to a message from a link (#/conversations/<id>?m=<messageId>).
  const targetIndex = messageId ? c.messages.findIndex((m) => m.id === messageId) : -1;
  const visible = Math.max(shown, targetIndex + 1, (current ?? -1) + 1);
  useEffect(() => {
    if (!messageId) return;
    const el = transcript.current?.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(messageId)}"]`);
    if (!el) return;
    el.scrollIntoView?.({ block: 'start' });
    el.focus({ preventScroll: true });
  }, [messageId, visible]);

  // Scroll to the current find result.
  useEffect(() => {
    if (current === undefined) return;
    const id = c.messages[current]?.id;
    if (!id) return;
    transcript.current?.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(id)}"]`)?.scrollIntoView?.({ block: 'center' });
  }, [current, c.messages]);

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
  const copyMessage = useCallback((m: Message) => actions.copyText(m.content, 'Message copied').then(() => undefined), [actions]);
  const copyCode = useCallback((code: string) => actions.copyText(code, 'Code copied').then(() => undefined), [actions]);

  const jumpTo = (id: string) => {
    const index = c.messages.findIndex((m) => m.id === id);
    if (index >= visible) setShown(index + 1);
    // Wait for a message beyond the first page to be drawn before scrolling to it.
    requestAnimationFrame(() => {
      const el = transcript.current?.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(id)}"]`);
      el?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
      el?.focus({ preventScroll: true });
    });
    if (!wide) setAppearance({ stackedPanel: false });
  };

  const showItem = (item: KnowledgeItem) => {
    const mark = transcript.current?.querySelector<HTMLElement>(`[data-mark-id="${CSS.escape(item.id)}"]`);
    if (mark) {
      mark.scrollIntoView?.({ block: 'center' });
      mark.focus();
      if (!wide) setAppearance({ stackedPanel: false });
      return;
    }
    const msgId = placed.messageOf.get(item.id);
    if (msgId) navigate({ name: 'conversations', id: c.id, messageId: msgId }, { replace: true });
  };

  return (
    <StoredImages.Provider value={storedImages ?? NO_IMAGES}>
    <article className={`ys-reader ys-reader--${mode}`} aria-labelledby="ys-reader-title">
      <div className="ys-reader__bar">
        <a className="ys-reader__back" href={href({ name: 'conversations' })}>
          <ArrowLeft aria-hidden="true" /> Library
        </a>
        <div className="ys-reader__bar-actions">
          <RecoveryButton chatId={c.id}/>
          <div className="ys-find" role="search" aria-label="Find in this conversation">
            <Search className="ys-find__icon" aria-hidden="true" />
            <input
              className="ys-find__input"
              type="text"
              placeholder="Find in chat"
              aria-label="Find in this conversation"
              value={find}
              onChange={(e) => {
                setFind(e.currentTarget.value);
                setCursor(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setCursor((n) => n + (e.shiftKey ? -1 : 1));
                } else if (e.key === 'Escape') {
                  setFind('');
                }
              }}
            />
            {find.trim() ? (
              <>
                <span className="ys-find__count" role="status" aria-live="polite">
                  {matches.length ? `${matches.indexOf(current!) + 1} of ${matches.length}` : 'No matches'}
                </span>
                <IconButton size="sm" label="Previous match" icon={<ChevronUp />} disabled={!matches.length} onClick={() => setCursor((n) => n - 1)} />
                <IconButton size="sm" label="Next match" icon={<ChevronDown />} disabled={!matches.length} onClick={() => setCursor((n) => n + 1)} />
                <IconButton size="sm" label="Clear search" icon={<X />} onClick={() => setFind('')} />
              </>
            ) : null}
          </div>
          <div className="ys-segmented" role="group" aria-label="Reading mode">
            <button type="button" aria-pressed={!clean} onClick={() => setMode('conversation')}>
              <MessagesSquare aria-hidden="true" /> Conversation
            </button>
            <button type="button" aria-pressed={clean} onClick={() => setMode('clean')}>
              <BookText aria-hidden="true" /> Clean
            </button>
          </div>
          <IconButton
            tooltipPlacement="bottom-end"
            label={favorite ? 'Remove from favourites' : 'Add to favourites'}
            icon={<Star className={favorite ? 'ys-star is-on' : 'ys-star'} />}
            size="sm"
            aria-pressed={favorite}
            onClick={() => kept.toggleFavorite(c.id)}
          />
          <IconButton
            tooltipPlacement="bottom-end"
            label={panelOpen ? 'Hide conversation panel' : 'Show conversation panel'}
            icon={panelOpen ? <PanelRightClose /> : <PanelRightOpen />}
            size="sm"
            aria-pressed={panelOpen}
            onClick={togglePanel}
          />
        </div>
      </div>

      <div className={`ys-reader__body${panelOpen ? '' : ' is-aside-hidden'}`}>
        <div className="ys-reader__main" data-src={c.provider}>
          <header className="ys-reader__header">
            <div className="ys-reader__eyebrow">
              <SourceSpine provider={c.provider} />
              <span>
                {providerLabel(c.provider)}
                {c.kind === 'clip' ? ' clip' : ''}
              </span>
            </div>
            <h1 id="ys-reader-title" className="ys-reader__title">
              {c.title}
            </h1>
            <p className="ys-reader__dates">
              {conversationDates(c)} {plural(c.messages.length, 'message')}.
            </p>
            <div className="ys-reader__toolbar">
              <div className="ys-reader__projects" aria-label="Projects">
                {projects.map((p) => (
                  <ProjectTag key={p.id} project={p} onRemove={() => void actions.unassign(p.id, [c.id]).catch(() => undefined)} />
                ))}
                <AssignMenu conversationId={c.id} />
                <a className="ys-button ys-button--secondary ys-button--sm" href={href({ name: 'graph', node: `c:${c.id}` })}>Explore connections</a>
              </div>
              <div className="ys-button-row">
                {c.url ? (
                  <Button size="sm" variant="ghost" icon={<ExternalLink />} onClick={() => backend.openExternal(c.url!)}>
                    Open original
                  </Button>
                ) : null}
                <Button size="sm" icon={<Download />} onClick={() => navigate({ name: 'export', ids: [c.id] })}>
                  Export
                </Button>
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
                    { id: 'export-more', label: 'Export in other formats…', icon: <Download />, onSelect: () => navigate({ name: 'export', ids: [c.id] }) },
                    ...(backend.fetchImage
                      ? [{ id: 'export-images', label: 'Export with images (zip)', icon: <Download />, onSelect: () => void actions.exportWithImages(c).catch(() => undefined) }]
                      : []),
                    { id: 'delete', label: 'Delete…', icon: <Trash2 />, danger: true, separatorBefore: true, onSelect: () => setConfirmDelete(true) },
                  ]}
                  renderTrigger={(props) => <IconButton {...props} label="More actions" icon={<MoreHorizontal />} size="sm" />}
                />
              </div>
            </div>
            {storedImages && backend.loadPictures ? (
              <MissingPictures key={c.id} conversation={c} stored={storedImages} onLoaded={() => setPicturesVersion((v) => v + 1)} />
            ) : null}
          </header>
          <details className="ys-stack">
            <summary>Chat recap · first question and latest reply</summary>
            {recap(c).map(m => <p key={m.id}><a href={href({name:'conversations',id:c.id,messageId:m.id})}>{m.role === 'user' ? 'Question' : 'Reply'}</a> {m.text}</p>)}
            <LocalSummary chats={[c]}/>
          </details>

          <div
            ref={transcript}
            className="ys-transcript"
            onFocusCapture={(e) => {
              const id = e.target.closest<HTMLElement>('[data-message-id]')?.dataset.messageId;
              if (id) noteOpened(c.id, Date.now(), id);
            }}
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
                clean={clean}
                marks={placed.marksByMessage.get(m.id)}
                whole={placed.wholeMessage.get(m.id)}
                targeted={m.id === messageId}
                match={current === i ? 'current' : matchSet.has(i) ? 'match' : 'none'}
                onCopy={copyMessage}
                onHighlight={highlightMessage}
                onReport={onReport}
                bookmarked={bookmarkedIds.has(m.id)}
                onBookmark={toggleBookmark}
                onSavePrompt={savePrompt}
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
        </div>

        <aside ref={panel} className="ys-reader__aside" aria-label="Conversation panel" hidden={!panelOpen}>
          <ReaderPanel key={c.id} conversation={c} items={items} placed={placed} notInline={notInline} onJump={jumpTo} onShowItem={showItem} />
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
    </StoredImages.Provider>
  );
}

interface MessageViewProps {
  conversation: Conversation;
  message: Message;
  index: number;
  clean: boolean;
  marks: MarkSpec[] | undefined;
  whole: KnowledgeItem[] | undefined;
  targeted: boolean;
  match: 'none' | 'match' | 'current';
  onCopy: (m: Message) => Promise<void>;
  onHighlight: (m: Message) => void;
  onReport: (messageId: string, missing: string[]) => void;
  bookmarked: boolean;
  onBookmark: (m: Message) => void;
  onSavePrompt: (m: Message) => void;
  onMarkActivate: (id: string) => void;
  onCopyCode: (code: string) => Promise<void>;
}

const MessageView = memo(function MessageView({
  conversation,
  message: m,
  index,
  clean,
  marks,
  whole,
  targeted,
  match,
  onCopy,
  onHighlight,
  onReport,
  onMarkActivate,
  bookmarked,
  onBookmark,
  onSavePrompt,
  onCopyCode,
}: MessageViewProps) {
  const images = useContext(StoredImages);
  const { words, tokens } = useMemo(() => textStats(m.content), [m.content]);
  const headingId = `ys-msg-${index}`;
  const long = m.content.length > LONG_MESSAGE;
  const [expanded, setExpanded] = useState(false);
  // A message you jumped to or searched for is always opened.
  // In clean reading a prompt is folded to its first line, unless you are looking for it or it carries a highlight.
  const foldPrompt = clean && m.role === 'user' && !expanded && !targeted && match === 'none' && !marks?.length && !whole?.length;
  const open = (!long || expanded || targeted || match !== 'none') && !foldPrompt;
  const onPlaced = useCallback(
    (ids: Set<string>) => onReport(m.id, (marks ?? []).filter((s) => !ids.has(s.id)).map((s) => s.id)),
    [m.id, marks, onReport],
  );
  return (
    <section
      className={`ys-message ys-message--${m.role}${targeted ? ' is-targeted' : ''}${match === 'current' ? ' is-current-match' : match === 'match' ? ' is-match' : ''}${(long && !open) || foldPrompt ? ' is-collapsed' : ''}${foldPrompt ? ' is-folded' : ''}${whole?.length ? ` is-highlighted ys-tone-${whole[0]!.type}` : ''}`}
      data-message-id={m.id}
      // A group, not a region: a long chat would otherwise list hundreds of identically named landmarks.
      role="group"
      aria-labelledby={headingId}
      tabIndex={-1}
    >
      <header className="ys-message__header">
        <h2 id={headingId} className="ys-message__role">
          {roleHeading(conversation, m.role)}
        </h2>
        {m.model ? <span className="ys-message__model">{m.model}</span> : null}
        {m.createdAt ? <time className="ys-message__time" dateTime={new Date(m.createdAt).toISOString()}>{formatDateTime(m.createdAt)}</time> : null}
        <span className="ys-message__stats" title="Token counts are estimates and vary by model">
          {plural(words, 'word')} · ≈ {plural(tokens, 'token')}
        </span>
        {whole?.map((item) => (
          <a key={item.id} href={href({ name: 'knowledge', id: item.id })} className="ys-message__badge">
            <TypeBadge item={item} />
          </a>
        ))}
        <span className="ys-message__actions">
          <BriefButton compact passage={{ conversationId: conversation.id, messageId: m.id }} />
          <IconButton
            size="sm"
            label={bookmarked ? 'Remove bookmark' : 'Bookmark this message'}
            icon={<Bookmark className={bookmarked ? 'ys-star is-on' : 'ys-star'} />}
            aria-pressed={bookmarked}
            onClick={() => onBookmark(m)}
          />
          <IconButton size="sm" label="Branch from here" icon={<GitBranch/>} onClick={()=>navigate({name:'studio',tool:'Branches',chat:conversation.id,message:m.id})}/>
          {m.role==='assistant' && <IconButton size="sm" label="Compare answer" icon={<Columns2/>} onClick={()=>navigate({name:'studio',tool:'Compare',chat:conversation.id,message:m.id})}/>}
          {m.role === 'user' ? <IconButton size="sm" label="Save as a prompt" icon={<NotebookPen />} onClick={() => onSavePrompt(m)} /> : null}
          <IconButton size="sm" label="Copy this message" icon={<Copy />} onClick={() => void onCopy(m).catch(() => undefined)} />
          <IconButton size="sm" label="Highlight this message or the selected text" icon={<Highlighter />} onClick={() => onHighlight(m)} />
        </span>
      </header>
      <div className="ys-message__content">
        <Markdown source={m.content} marks={marks} onMarksPlaced={marks?.length ? onPlaced : undefined} onMarkActivate={onMarkActivate} onCopyCode={onCopyCode} images={images} />
      </div>
      {(long || (clean && m.role === 'user')) && !targeted && match === 'none' ? (
        <button type="button" className="ys-message__toggle" aria-expanded={open} onClick={() => setExpanded((v) => !v)}>
          {foldPrompt ? 'Show full prompt' : !long ? 'Fold prompt' : open ? 'Show less' : `Show all ${Math.round(m.content.length / 100) / 10}k characters`}
        </button>
      ) : null}
    </section>
  );
});
