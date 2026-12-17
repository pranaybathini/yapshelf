import { Button, Kbd } from '@yapshelf/ui';
import { ArrowRight, Check, Plug, Search, Shuffle, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { GraphView } from './Graph';
import { BackupReminder } from '../components/BackupReminder';
import { UpgradeCopyNotice } from '../components/UpgradeCopyNotice';
import { ImportButton } from '../components/ImportButton';
import { ProjectDot, Section, SourceSpine, TypeBadge } from '../components/common';
import { SyncStatusLine } from '../components/SyncStatus';
import { useActions, useBackend, useLibrary, useView } from '../context';
import { useKept } from '../data/kept';
import { useLocalState } from '../data/local-state';
import { displayQuote, formatNumber, plural, relativeTime } from '../format';
import { href, navigate } from '../router';

export function HomeView() {
  const library = useLibrary();
  const view = useView();
  const actions = useActions();
  const local = useLocalState();
  const kept = useKept();
  const [query, setQuery] = useState('');

  const [filter, setFilter] = useState<'Recent' | 'Starred' | 'Bookmarks' | 'Highlights' | 'Projects'>('Recent');
  const [rediscovered, setRediscovered] = useState<string>();
  const bySaved = useMemo(() => library.conversations
    .filter((c) => !library.meta.get(c.id)?.archivedAt)
    .sort((a, b) => b.savedAt - a.savedAt), [library.conversations, library.meta]);
  const recent = local.recent.find((entry) => library.conversationsById.has(entry.id) && !library.meta.get(entry.id)?.archivedAt);
  const last = recent ? library.conversationsById.get(recent.id) : undefined;
  const featured = bySaved.find((c) => c.id === rediscovered) ?? last ?? bySaved[0];
  const resume = !!last && featured === last;
  const passage = featured?.messages.find((m) => resume && m.id === recent?.messageId) ?? featured?.messages[0];
  const bookmarks = useMemo(() => filter !== 'Bookmarks' ? [] : bySaved.flatMap((chat) => {
    const saved = library.meta.get(chat.id)?.bookmarks;
    if (!saved?.length) return [];
    const messages = new Map(chat.messages.map((m) => [m.id, m]));
    return saved.flatMap((bookmark) => {
      const message = messages.get(bookmark.messageId);
      return message ? [{ chat, message, bookmark }] : [];
    });
  }).sort((a, b) => b.bookmark.createdAt - a.bookmark.createdAt), [bySaved, library.meta, filter]);

  const rediscover = () => {
    const candidates = bySaved.filter((c) => c !== featured && c !== last);
    setRediscovered(candidates[Math.floor(Math.random() * candidates.length)]?.id);
  };
  const chats = filter === 'Starred' ? bySaved.filter((c) => kept.isFavorite(c.id)) : bySaved.slice(0, 8);
  const highlights = useMemo(
    () => library.items.filter((i) => i.anchor && i.review !== 'rejected' && !i.supersededBy).slice(0, 30),
    [library.items],
  );
  const suggested = useMemo(() => library.items.filter((i) => i.review === 'suggested'), [library.items]);
  const open = useMemo(
    () => library.items.filter((i) => (i.type === 'question' || i.type === 'task') && i.status === 'open' && i.review === 'approved' && !i.supersededBy),
    [library.items],
  );
  const projects = library.projects.filter((p) => !p.archivedAt);
  const projectNames = (id: string) => view.projectIdsFor(id)
    .map((projectId) => view.projectsById.get(projectId))
    .filter((project) => project && !project.archivedAt)
    .map((project) => project?.name)
    .join(', ');

  if (!library.conversations.length && !library.projects.length && !library.items.length) return <Welcome />;

  const search = (e: FormEvent) => {
    e.preventDefault();
    navigate({ name: 'search', q: query.trim() });
  };

  return (
    <div className="ys-page ys-home2">
      <UpgradeCopyNotice />
      <BackupReminder />
      <header className="ys-home-search">
        <h1 className="ys-visually-hidden">Your library</h1>
        <form className="ys-home2__search" role="search" onSubmit={search}>
          <Search aria-hidden="true" />
          <input type="search" aria-label="Search your library" placeholder="Search your library" value={query} onChange={(e) => setQuery(e.target.value)} />
          <Kbd>/</Kbd>
        </form>
        <ImportButton>Import</ImportButton>
      </header>
      {featured ? (
        <section className="ys-home2__hero" aria-label="Reading suggestions">
          <div className="ys-home-intro">
            <p className="ys-resume-label">{resume ? 'Continue reading' : featured.id === rediscovered ? 'From your library' : 'Last saved'} · {providerName(featured.provider)}</p>
            <h2>{featured.title}</h2>
            <p className="ys-resume-quote">{displayQuote(passage?.content.slice(0, 400) ?? '')}</p>
            <div className="ys-resume-actions">
              <a className="ys-button ys-button--primary ys-button--md" href={href({ name: 'conversations', id: featured.id, messageId: passage?.id })}>
                {resume ? 'Resume' : 'Read chat'} <ArrowRight aria-hidden="true" />
              </a>
              {bySaved.length > 1 && <Button variant="ghost" icon={<Shuffle />} onClick={rediscovered ? () => setRediscovered(undefined) : rediscover}>
                {rediscovered ? 'Back to latest' : 'Rediscover'}
              </Button>}
            </div>
          </div>
          <GraphView preview />
        </section>
      ) : <a href={href({ name: 'conversations' })}>Browse the library and archive</a>}

      {suggested.length ? (
        <a className="ys-home2__notice" href={href({ name: 'knowledge', queue: true })}>
          <span>
            <strong>{plural(suggested.length, 'highlight')}</strong> proposed for you to keep or dismiss
          </span>
          <span className="ys-home2__notice-go">
            Review <ArrowRight aria-hidden="true" />
          </span>
        </a>
      ) : null}

      <div className="ys-home2__main">
          <div className="ys-home-filters" role="group" aria-label="Browse your library">
            {(['Recent', 'Starred', 'Bookmarks', 'Highlights', 'Projects'] as const).map((name) => (
              <button type="button" key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>{name}</button>
            ))}
          </div>
          {filter === 'Bookmarks' && <Section title="Bookmarked messages">
            {bookmarks.length ? <ul className="ys-shelf">
              {bookmarks.map(({ chat, message, bookmark }) => (
                <li key={bookmark.id}>
                  <a className="ys-shelf__row" href={href({ name: 'conversations', id: chat.id, messageId: message.id })}>
                    <SourceSpine provider={chat.provider} />
                    <span className="ys-recent-text"><strong>{bookmark.label ?? chat.title}</strong>
                      <small>{displayQuote(message.content.slice(0, 170))}</small>
                    </span>
                    <span className="ys-shelf__meta">{relativeTime(bookmark.createdAt)}</span>
                  </a>
                </li>
              ))}
            </ul> : <p className="ys-muted">Bookmark a message while reading to return to that exact spot.</p>}
          </Section>}
          {(filter === 'Recent' || filter === 'Starred') && <Section title={filter === 'Recent' ? 'Recently saved' : 'Starred conversations'} actions={<a href={href({ name: 'conversations' })}>Open the library</a>}>
            <ul className="ys-shelf">
              {!chats.length && <li className="ys-muted">{filter === 'Starred' ? 'Star a chat in the reader to pin it here.' : 'No active chats yet.'}</li>}
              {chats.map((c) => (
                <li key={c.id}>
                  <a className="ys-shelf__row" href={href({ name: 'conversations', id: c.id })}>
                    <SourceSpine provider={c.provider} />
                    <span className="ys-recent-text"><strong>{c.title}</strong>
                      <small>{[projectNames(c.id), displayQuote(c.messages[0]?.content.slice(0, 170) ?? '')].filter(Boolean).join(' · ')}</small>
                    </span>
                    <span className="ys-shelf__source">{providerName(c.provider)}</span>
                    <span className="ys-shelf__meta">{relativeTime(c.savedAt)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </Section>}

          {filter === 'Highlights' && <Section title="Lines you kept" actions={highlights.length ? <a href={href({ name: 'knowledge' })}>All highlights</a> : undefined}>
            {highlights.length ? (
              <ul className="ys-quotes">
                {highlights.map((item) => (
                  <li key={item.id} className="ys-quotes__item">
                    <blockquote>{displayQuote(item.anchor?.quote ?? item.content)}</blockquote>
                    <p className="ys-quotes__source">
                      <TypeBadge item={item} />
                      <a href={href({ name: 'knowledge', id: item.id })}>{item.title}</a>
                      <span>{relativeTime(item.createdAt)}</span>
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ys-muted">Select text in any conversation and choose Highlight. What you keep shows up here.</p>
            )}
          </Section>}

          {open.length ? (
            <Section title="Still open">
              <ul className="ys-shelf">
                {open.slice(0, 5).map((item) => (
                  <li key={item.id} className="ys-shelf__row ys-shelf__row--static">
                    <TypeBadge item={item} />
                    <a className="ys-shelf__title" href={href({ name: 'knowledge', id: item.id })}>
                      {item.title}
                    </a>
                    <Button size="sm" variant="ghost" icon={<Check />} onClick={() => void actions.setStatus(item, 'done').catch(() => undefined)}>
                      Done
                    </Button>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
          {filter === 'Projects' && <Section title="Projects" actions={<a href={href({ name: 'projects' })}>All</a>}>
            {projects.length ? (
              <ul className="ys-mini">
                {projects.map((p) => (
                  <li key={p.id}>
                    <a href={href({ name: 'project', id: p.id, tab: 'overview' })}>
                      <ProjectDot color={p.color} />
                      <span>{p.name}</span>
                      <span className="ys-mini__count">{formatNumber(view.conversationIdsFor(p.id).length)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ys-muted ys-small">
                No projects yet. <a href={href({ name: 'projects' })}>Create one</a> to group related conversations.
              </p>
            )}
          </Section>}

          {suggested.length ? (
            <Section title="Waiting for you">
              <ul className="ys-shelf">
                {suggested.slice(0, 3).map((item) => (
                  <li key={item.id} className="ys-shelf__row ys-shelf__row--static ys-shelf__row--stack">
                    <a className="ys-shelf__title" href={href({ name: 'knowledge', id: item.id })}>
                      {item.title}
                    </a>
                    <span className="ys-row-actions">
                      <Button size="sm" variant="ghost" icon={<Check />} onClick={() => void actions.review([item.id], 'approved').catch(() => undefined)}>
                        Keep
                      </Button>
                      <Button size="sm" variant="ghost" icon={<X />} onClick={() => void actions.review([item.id], 'rejected').catch(() => undefined)}>
                        Dismiss
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
          <details className="ys-local-status">
            <summary>Backup and folder sync</summary>
            <SyncStatusLine />
          </details>
      </div>
    </div>
  );
}

function providerName(p: string): string {
  return p === 'chatgpt' ? 'ChatGPT' : p === 'claude' ? 'Claude' : p;
}

/** The first screen of an empty library: what YapShelf is for, and the ways to start. */
function Welcome() {
  const backend = useBackend();
  const capture = backend.capabilities.captureTabs;
  return (
    <div className="ys-page ys-welcome">
      <div className="ys-welcome__art" aria-hidden="true">
        <div className="ys-floating-pages">
          <div /><div /><div><Search /><i /><i /><i /></div>
        </div>
      </div>
      <h1 className="ys-welcome__title">A quiet place for the conversations worth keeping.</h1>
      <p className="ys-welcome__lede">
        Save your best chats with AI, find them again, highlight what matters and gather it into projects. Everything stays in this browser;
        nothing is uploaded.
      </p>
      <div className="ys-welcome__actions">
        {capture && <Button variant="primary" onClick={() => backend.openExternal('https://chatgpt.com/')}>Open ChatGPT</Button>}
        {capture && <Button onClick={() => backend.openExternal('https://claude.ai/')}>Open Claude</Button>}
        <ImportButton variant={capture ? 'secondary' : 'primary'}>Import an export</ImportButton>
        {!capture && <a className="ys-button ys-button--secondary ys-button--md" href={href({ name: 'connections' })}>
          <Plug aria-hidden="true" /> Connect an AI app
        </a>}
      </div>
      <p className="ys-welcome__providers">
        Works with <strong>ChatGPT</strong> and <strong>Claude</strong>
      </p>

      <ol className="ys-welcome__steps" aria-label="Getting started">
        <li>
          <h2>Save as you chat</h2>
          <p>Use the YapShelf button on ChatGPT or Claude to keep a conversation the moment it gets useful.</p>
        </li>
        <li>
          <h2>Or bring your history</h2>
          <p>Import the export file ChatGPT or Claude sends you (.zip or conversations.json), or a YapShelf backup.</p>
        </li>
        <li>
          <h2>Highlight and shelve</h2>
          <p>Select a passage to keep it as a highlight, then group related chats into projects.</p>
        </li>
      </ol>
    </div>
  );
}
