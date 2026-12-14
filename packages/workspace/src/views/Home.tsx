import { Button, Kbd } from '@yapshelf/ui';
import { ArrowRight, Check, Plug, Search, Star, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { BackupReminder } from '../components/BackupReminder';
import { ImportButton } from '../components/ImportButton';
import { ProjectDot, ProviderAvatar, Section, TypeBadge } from '../components/common';
import { SyncStatusLine } from '../components/SyncStatus';
import { useActions, useLibrary, useView } from '../context';
import { useKept } from '../data/kept';
import { useLocalState } from '../data/local-state';
import { displayQuote, formatNumber, plural, relativeTime } from '../format';
import { href, navigate } from '../router';

function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function HomeView() {
  const library = useLibrary();
  const view = useView();
  const actions = useActions();
  const local = useLocalState();
  const kept = useKept();
  const [query, setQuery] = useState('');

  const bySaved = useMemo(() => [...library.conversations].sort((a, b) => b.savedAt - a.savedAt), [library.conversations]);
  const opened = useMemo(
    () => local.recent.map((r) => library.conversationsById.get(r.id)).filter((c) => c !== undefined).slice(0, 4),
    [local.recent, library.conversationsById],
  );
  const favorites = useMemo(
    () => kept.favorites.map((id) => library.conversationsById.get(id)).filter((c) => c !== undefined).slice(0, 5),
    [kept.favorites, library.conversationsById],
  );
  const highlights = useMemo(
    () => library.items.filter((i) => i.anchor && i.review !== 'rejected' && !i.supersededBy).slice(0, 4),
    [library.items],
  );
  const suggested = useMemo(() => library.items.filter((i) => i.review === 'suggested'), [library.items]);
  const open = useMemo(
    () => library.items.filter((i) => (i.type === 'question' || i.type === 'task') && i.status === 'open' && i.review === 'approved' && !i.supersededBy),
    [library.items],
  );
  const projects = library.projects.filter((p) => !p.archivedAt);

  if (!library.conversations.length && !library.projects.length && !library.items.length) return <Welcome />;

  const search = (e: FormEvent) => {
    e.preventDefault();
    navigate({ name: 'search', q: query.trim() });
  };

  return (
    <div className="ys-page ys-home2">
      <BackupReminder />
      <header className="ys-home2__hero">
        <p className="ys-home2__eyebrow">{greeting()}</p>
        <h1 className="ys-home2__title">Your library</h1>
        <p className="ys-home2__lede">
          {plural(library.conversations.length, 'conversation')} saved
          {projects.length ? `, shelved in ${plural(projects.length, 'project')}` : ''}
          {highlights.length ? `, with ${plural(library.items.filter((i) => i.anchor && i.review !== 'rejected').length, 'highlight')}` : ''}.
        </p>
        <div className="ys-home2__actions">
          <form className="ys-home2__search" role="search" onSubmit={search}>
            <Search aria-hidden="true" />
            <input type="search" aria-label="Search your library" placeholder="Search everything you have saved" value={query} onChange={(e) => setQuery(e.target.value)} />
            <Kbd>/</Kbd>
          </form>
          <ImportButton>Import</ImportButton>
        </div>
      </header>

      {suggested.length ? (
        <a className="ys-home2__notice" href={href({ name: 'knowledge', queue: true })}>
          <span>
            <strong>{plural(suggested.length, 'suggestion')}</strong> waiting for your review
          </span>
          <span className="ys-home2__notice-go">
            Review <ArrowRight aria-hidden="true" />
          </span>
        </a>
      ) : null}

      <div className="ys-home2__grid">
        <div className="ys-home2__main">
          {opened.length ? (
            <Section title="Continue reading">
              <ul className="ys-continue">
                {opened.map((c) => (
                  <li key={c.id}>
                    <a className="ys-continue__item" href={href({ name: 'conversations', id: c.id })}>
                      <span className="ys-continue__title">{c.title}</span>
                      <span className="ys-continue__meta">
                        {providerName(c.provider)} · opened {relativeTime(local.recent.find((r) => r.id === c.id)!.at)}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          <Section title="Recently saved" actions={<a href={href({ name: 'conversations' })}>All conversations</a>}>
            <ul className="ys-shelf">
              {bySaved.slice(0, 6).map((c) => (
                <li key={c.id}>
                  <a className="ys-shelf__row" href={href({ name: 'conversations', id: c.id })}>
                    <ProviderAvatar provider={c.provider} />
                    <span className="ys-shelf__title">{c.title}</span>
                    <span className="ys-shelf__meta">{relativeTime(c.savedAt)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Recent highlights" actions={highlights.length ? <a href={href({ name: 'knowledge' })}>All highlights</a> : undefined}>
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
          </Section>

          {open.length ? (
            <Section title="Open questions and tasks">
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
        </div>

        <aside className="ys-home2__side" aria-label="Shelves">
          <Section title="Favourites">
            {favorites.length ? (
              <ul className="ys-mini">
                {favorites.map((c) => (
                  <li key={c.id}>
                    <a href={href({ name: 'conversations', id: c.id })}>
                      <Star aria-hidden="true" className="ys-mini__star" />
                      <span>{c.title}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ys-muted ys-small">Star a conversation to keep it close.</p>
            )}
          </Section>

          <Section title="Projects" actions={<a href={href({ name: 'projects' })}>All</a>}>
            {projects.length ? (
              <ul className="ys-mini">
                {projects.slice(0, 6).map((p) => (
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
          </Section>

          <Section title="Backup and sync">
            <SyncStatusLine />
          </Section>

          {suggested.length ? (
            <Section title="To review">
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
        </aside>
      </div>
    </div>
  );
}

function providerName(p: string): string {
  return p === 'chatgpt' ? 'ChatGPT' : p === 'claude' ? 'Claude' : p;
}

/** The first screen of an empty library: what YapShelf is for, and the ways to start. */
function Welcome() {
  return (
    <div className="ys-page ys-welcome">
      <div className="ys-welcome__art" aria-hidden="true">
        <svg viewBox="0 0 320 180" focusable="false">
          <line x1="20" y1="150" x2="300" y2="150" className="ys-art__shelf" />
          <rect x="42" y="58" width="26" height="92" rx="3" className="ys-art__book ys-art__book--a" />
          <rect x="72" y="42" width="30" height="108" rx="3" className="ys-art__book ys-art__book--b" />
          <rect x="106" y="66" width="22" height="84" rx="3" className="ys-art__book ys-art__book--c" />
          <rect x="132" y="50" width="28" height="100" rx="3" className="ys-art__book ys-art__book--a" />
          <path d="M168 150 L182 66 L206 70 L192 152 Z" className="ys-art__book ys-art__book--lean" />
          <rect x="226" y="72" width="40" height="78" rx="3" className="ys-art__book ys-art__book--d" />
          <rect x="272" y="60" width="18" height="90" rx="3" className="ys-art__book ys-art__book--b" />
          <line x1="50" y1="76" x2="60" y2="76" className="ys-art__line" />
          <line x1="80" y1="62" x2="94" y2="62" className="ys-art__line" />
          <line x1="236" y1="88" x2="256" y2="88" className="ys-art__line" />
          <line x1="236" y1="96" x2="250" y2="96" className="ys-art__line" />
        </svg>
      </div>
      <p className="ys-home2__eyebrow">{greeting()}</p>
      <h1 className="ys-welcome__title">A quiet place for the conversations worth keeping.</h1>
      <p className="ys-welcome__lede">
        Save your best chats with AI, find them again, highlight what matters and gather it into projects. Everything stays in this browser;
        nothing is uploaded.
      </p>
      <div className="ys-welcome__actions">
        <ImportButton variant="primary">Import an export</ImportButton>
        <a className="ys-button ys-button--secondary ys-button--md" href={href({ name: 'connections' })}>
          <Plug aria-hidden="true" /> Connect an AI app
        </a>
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
