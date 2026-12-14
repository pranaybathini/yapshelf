import { Badge, Button, Tabs } from '@yapshelf/ui';
import type { KnowledgeItem } from '@yapshelf/core/model';
import type { Conversation } from '@yapshelf/core/schema';
import { useMemo, useState } from 'react';
import { useLibrary, useView } from '../context';
import type { ConversationHighlights as Placed } from '../data/highlights';
import { similarConversations } from '@yapshelf/core/graph';
import { conversationStats } from '@yapshelf/core/stats';
import { outlineOf, relatedConversations } from '../data/related';
import { conversationTime } from '../data/store';
import { displayQuote, formatDate, formatDateTime, formatNumber, plural, providerLabel, REVIEW_LABELS } from '../format';
import { useAppearance } from '../theme';
import { ContextMeter } from './ContextMeter';
import { href } from '../router';
import { ProjectDot, TypeBadge } from './common';
import { OpenAtMessage } from './OpenAtMessage';
import { AboutChat } from './AboutChat';

type PanelTab = 'contents' | 'highlights' | 'notes' | 'related' | 'info';

export interface ReaderPanelProps {
  conversation: Conversation;
  /** Highlights and knowledge from this conversation, rejected ones left out. */
  items: KnowledgeItem[];
  placed: Placed;
  /** Item ids that were found in the data but could not be drawn inline. */
  notInline: ReadonlySet<string>;
  onJump: (messageId: string) => void;
  onShowItem: (item: KnowledgeItem) => void;
}

/** The reader's side panel: contents, highlights, notes, related conversations and key facts. */
export function ReaderPanel({ conversation: c, items, placed, notInline, onJump, onShowItem }: ReaderPanelProps) {
  const library = useLibrary();
  const view = useView();
  const [tab, setTab] = useState<PanelTab>('highlights');
  const outline = useMemo(() => outlineOf(c), [c]);
  // Text similarity is only worked out when the Related tab is open; it reads the whole library once.
  const similar = useMemo(
    () => (tab === 'related' ? new Map(similarConversations(library.conversations, c.id, { limit: 12 }).map((s) => [s.id, s.score])) : undefined),
    [tab, library.conversations, c.id],
  );
  const related = useMemo(() => relatedConversations(c, library.conversations, (id) => view.projectIdsFor(id), 5, similar), [c, library.conversations, view, similar]);
  const notes = items.filter((i) => i.type === 'note');
  const bookmarks = library.meta.get(c.id)?.bookmarks ?? [];
  const highlights = items.filter((i) => !placed.unavailable.includes(i));

  return (
    <Tabs
      label="Conversation panel"
      className="ys-panel-tabs"
      value={tab}
      onChange={(id) => setTab(id as PanelTab)}
      tabs={[
        { id: 'contents', label: 'Contents', meta: outline.length ? outline.length : undefined },
        { id: 'highlights', label: 'Highlights', meta: items.length ? items.length : undefined },
        { id: 'notes', label: 'Notes', meta: notes.length ? notes.length : undefined },
        { id: 'related', label: 'Related' },
        { id: 'info', label: 'Info' },
      ]}
    >
      {tab === 'contents' && bookmarks.length ? (
        <section className="ys-about" aria-label="Bookmarks">
          <h3 className="ys-section__title">Bookmarks</h3>
          <ul className="ys-toc">
            {bookmarks.map((b) => {
              const index = c.messages.findIndex((m) => m.id === b.messageId);
              const message = c.messages[index];
              return (
                <li key={b.id}>
                  <button type="button" disabled={!message} onClick={() => onJump(b.messageId)}>
                    <span className="ys-toc__n">{index + 1 || '?'}</span>
                    <span>{b.label || (message ? message.content.replace(/[*_`#>~]/g, '').replace(/\s+/g, ' ').trim().slice(0, 70) : 'Message no longer in this chat')}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {tab === 'contents' ? (
        outline.length ? (
          <ol className="ys-toc">
            {outline.map((o) => (
              <li key={`${o.messageId}-${o.label}`}>
                <button type="button" onClick={() => onJump(o.messageId)}>
                  <span className="ys-toc__n">{o.index + 1}</span>
                  <span>{o.label}</span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="ys-muted ys-small">Nothing to list yet. Prompts and headings appear here.</p>
        )
      ) : null}

      {tab === 'highlights' ? (
        <div className="ys-panel-body">
          <p className="ys-muted ys-small">Select text in a message to highlight it.</p>
          {highlights.length ? (
            <ul className="ys-hl-list">
              {highlights.map((item) => (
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
                      <Button size="sm" variant="ghost" onClick={() => onShowItem(item)}>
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
                These came from text that is no longer in this conversation, usually because it was saved again after an edit. They are kept with their
                original quote.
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
        </div>
      ) : null}

      {tab === 'notes' ? <AboutChat conversation={c} /> : null}

      {tab === 'notes' ? (
        notes.length ? (
          <ul className="ys-hl-list">
            {notes.map((n) => (
              <li key={n.id} className="ys-hl-item">
                <a className="ys-hl-item__title" href={href({ name: 'knowledge', id: n.id })}>
                  {n.title}
                </a>
                {n.content && n.content !== n.title ? <p className="ys-hl-item__comment">{displayQuote(n.content)}</p> : null}
                {placed.messageOf.has(n.id) ? (
                  <Button size="sm" variant="ghost" onClick={() => onShowItem(n)}>
                    Show in conversation
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="ys-muted ys-small">No notes on this conversation. Select text, choose the Note type and add your own words.</p>
        )
      ) : null}

      {tab === 'related' ? (
        related.length ? (
          <ul className="ys-mini ys-mini--wrap">
            {related.map((r) => (
              <li key={r.id}>
                <a href={href({ name: 'conversations', id: r.id })}>
                  <span>{r.title}</span>
                  <span className="ys-mini__count">{formatDate(conversationTime(r))}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ys-muted ys-small">Nothing related yet. Conversations in the same project, or with similar titles, show up here.</p>
        )
      ) : null}

      {tab === 'info' ? <KeyInfo conversation={c} highlights={items.filter((i) => i.anchor).length} /> : null}
    </Tabs>
  );
}

function KeyInfo({ conversation: c, highlights }: { conversation: Conversation; highlights: number }) {
  const view = useView();
  const projects = view.projectIdsFor(c.id).map((id) => view.projectsById.get(id)).filter((p) => p !== undefined);
  const stats = useMemo(() => conversationStats(c), [c]);
  const [appearance, setAppearance] = useAppearance();
  const models = [...new Set(c.messages.map((m) => m.model).filter((m): m is string => !!m))];
  let host: string | undefined;
  try {
    host = c.url ? new URL(c.url).host : undefined;
  } catch {
    host = undefined;
  }
  const rows: [string, React.ReactNode][] = [
    ['Source', `${providerLabel(c.provider)}${c.kind === 'clip' ? ' clip' : ''}${host ? ` · ${host}` : ''}`],
    ['Messages', plural(c.messages.length, 'message')],
    ['Words', `${formatNumber(stats.words)} · about ${plural(stats.minutes, 'minute')} to read`],
    ['Characters', formatNumber(stats.characters)],
    ['Tokens', `≈ ${formatNumber(stats.tokens)} (estimate)`],
    ['Yours / theirs', `${formatNumber(stats.yours.words)} / ${formatNumber(stats.theirs.words)} words`],
    ...(stats.codeBlocks ? ([['Code', `${plural(stats.codeBlocks, 'block')}, ${plural(stats.codeLines, 'line')}`]] as [string, string][]) : []),
    ...(c.createdAt ? ([['Started', formatDateTime(c.createdAt)]] as [string, string][]) : []),
    ['Saved', formatDateTime(c.savedAt)],
    ...(c.updatedAt ? ([['Updated', formatDateTime(c.updatedAt)]] as [string, string][]) : []),
    ...(models.length ? ([['Models', models.join(', ')]] as [string, string][]) : []),
    ['Highlights', formatNumber(highlights)],
    [
      'Projects',
      projects.length ? (
        <span className="ys-info__projects">
          {projects.map((p) => (
            <a key={p.id} href={href({ name: 'project', id: p.id, tab: 'overview' })}>
              <ProjectDot color={p.color} /> {p.name}
            </a>
          ))}
        </span>
      ) : (
        'None'
      ),
    ],
  ];
  return (
    <>
      <ContextMeter tokens={stats.tokens} window={appearance.contextWindow} onChange={(contextWindow) => setAppearance({ contextWindow })} />
      <dl className="ys-info">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
      </dl>
    </>
  );
}
