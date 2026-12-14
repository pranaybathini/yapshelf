import { Button, EmptyState, Input, PageHeader, Select } from '@yapshelf/ui';
import { PROVIDERS, type Provider } from '@yapshelf/core/schema';
import { Bookmark, Search as SearchIcon, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { HighlightTerms, ProviderAvatar } from '../components/common';
import { useLibrary, useSearchIndexHolder } from '../context';
import { SEARCH_ADAPTER, SEARCH_KINDS, type LibraryHit } from '../data/search-adapter';
import { isSaved, removeSavedSearch, saveSearch, useSavedSearches } from '../data/saved-searches';
import { snapshotOf } from '../data/store';
import { formatNumber, providerLabel, typeLabel } from '../format';
import { href, navigate } from '../router';

const LIMIT = 50;

export function SearchView({ query }: { query: string }) {
  const library = useLibrary();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(query);
  const [provider, setProvider] = useState<'' | Provider>('');
  const [projectId, setProjectId] = useState('');
  const deferred = useDeferredValue(text);
  const saved = useSavedSearches();
  const current = { query: text, provider: provider || undefined, projectId: projectId || undefined };

  useEffect(() => {
    input.current?.focus();
  }, []);

  // The index is kept up to date in slices, and only for what changed, so a save while Search is open
  // re-indexes one conversation instead of the library. `built` counts finished updates.
  const index = useSearchIndexHolder();
  const [built, setBuilt] = useState(0);
  useEffect(() => {
    const token = { aborted: false };
    void index.syncAsync(snapshotOf(library), { signal: token }).then((done) => {
      if (!done) return;
      setBuilt((n) => n + 1);
    });
    return () => {
      token.aborted = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, library.conversations, library.items, library.projectConversations]);
  const result = useMemo(
    () => (deferred.trim() && built > 0 ? index.search(deferred, { provider: provider || undefined, projectId: projectId || undefined, limit: LIMIT }) : undefined),
    // `built` re-runs the search once the index has caught up with the library.
    [index, built, deferred, provider, projectId],
  );

  const scope = SEARCH_ADAPTER === 'conversation-fallback' ? 'Searching conversation titles and text.' : 'Searching conversations, messages and knowledge.';

  return (
    <div className="ys-page ys-page--narrow">
      <PageHeader eyebrow="Search" title="Search your library" />
      <form
        role="search"
        className="ys-search-form"
        onSubmit={(e) => {
          e.preventDefault();
          navigate({ name: 'search', q: text }, { replace: true });
        }}
      >
        <Input
          id="ys-search-input"
          ref={input}
          label="Search"
          hideLabel
          type="search"
          placeholder="Search everything"
          value={text}
          hint={scope}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="ys-filters__row">
          <Select
            label="Source"
            hideLabel
            value={provider}
            onChange={(e) => setProvider(e.target.value as '' | Provider)}
            options={[{ value: '', label: 'All sources' }, ...PROVIDERS.map((p) => ({ value: p, label: providerLabel(p) }))]}
          />
          <Select
            label="Project"
            hideLabel
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            options={[{ value: '', label: 'Any project' }, ...library.projects.map((p) => ({ value: p.id, label: p.name }))]}
          />
        </div>
      </form>

      <div className="ys-saved">
        <Button
          size="sm"
          variant="secondary"
          icon={<Bookmark />}
          disabled={!text.trim() || isSaved(current, saved)}
          onClick={() => saveSearch(current)}
        >
          {isSaved(current, saved) ? 'Saved' : 'Save this search'}
        </Button>
        {saved.length ? (
          <ul className="ys-saved__list" aria-label="Saved searches (on this device)">
            {saved.map((q) => {
              const label = [q.query, q.provider ? providerLabel(q.provider) : '', q.projectId ? library.projects.find((p) => p.id === q.projectId)?.name ?? '' : ''].filter(Boolean).join(' · ');
              return (
                <li key={q.id}>
                  <button
                    type="button"
                    className="ys-saved__use"
                    onClick={() => {
                      setText(q.query);
                      setProvider(q.provider ?? '');
                      setProjectId(q.projectId ?? '');
                      navigate({ name: 'search', q: q.query }, { replace: true });
                    }}
                  >
                    {label}
                  </button>
                  <button type="button" className="ys-saved__remove" aria-label={`Remove saved search ${q.query}`} onClick={() => removeSavedSearch(q.id)}>
                    <X />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      <div aria-live="polite" className="ys-search-count">
        {result ? (result.total ? `${formatNumber(result.total)} result${result.total === 1 ? '' : 's'}${result.total > LIMIT ? `, showing the first ${LIMIT}` : ''}` : '') : ''}
      </div>

      {!result && deferred.trim() && built === 0 ? (
        <p className="ys-muted" role="status">
          Getting your library ready to search…
        </p>
      ) : !result ? (
        <EmptyState icon={<SearchIcon />} title="Find anything you saved" description={`Type to search. ${SEARCH_KINDS.length < 3 ? 'Knowledge items are listed in Knowledge.' : ''}`} />
      ) : result.hits.length ? (
        <ol className="ys-results">
          {result.hits.map((hit) => (
            <li key={`${hit.kind}:${hit.id}`}>
              <a className="ys-result" href={hitHref(hit)}>
                <span className="ys-result__head">
                  {hit.provider ? <ProviderAvatar provider={hit.provider} /> : null}
                  <span className="ys-result__title">
                    <HighlightTerms text={hit.title} terms={hit.terms} />
                  </span>
                  <span className="ys-result__kind">{hit.kind === 'item' && hit.itemType ? typeLabel(hit.itemType) : hit.kind === 'message' ? 'Message' : 'Conversation'}</span>
                </span>
                {hit.snippet ? (
                  <span className="ys-result__snippet">
                    <HighlightTerms text={hit.snippet} terms={hit.terms} />
                  </span>
                ) : null}
              </a>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState title="No results" description="Try fewer or different words. Search matches word beginnings and small typos." />
      )}
    </div>
  );
}

function hitHref(hit: LibraryHit): string {
  if (hit.kind === 'item' && hit.itemId) return href({ name: 'knowledge', id: hit.itemId });
  return href({ name: 'conversations', id: hit.conversationId ?? hit.id, messageId: hit.messageId });
}
