import { AskButton } from '../components/AskLibrary';
import {narrowHits, scopes, type Scope} from '@yapshelf/core/search-refine';
import {useMeaning} from '../data/useMeaning';
import { Button, Dialog, EmptyState, Input, PageHeader, Select } from '@yapshelf/ui';
import { PROVIDERS, type Provider } from '@yapshelf/core/schema';
import { Bookmark, PanelRightOpen, Search as SearchIcon, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ResultPreview } from '../components/ResultPreview';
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
  const [selected, setSelected] = useState('');
  const [sheet, setSheet] = useState(false);
  const [text, setText] = useState(query);
  const [provider, setProvider] = useState<'' | Provider>('');
  const [projectId, setProjectId] = useState('');
  const deferred = useDeferredValue(text);
  const saved = useSavedSearches();
  const [semantic,setSemantic]=useState(false);
  const [filter,setFilter]=useState<Scope>('All results');
  const [limit,setLimit]=useState(LIMIT);
  const current = { semantic,filter,query: text, provider: provider || undefined, projectId: projectId || undefined };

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
  const meaning=useMeaning(semantic,library,deferred,provider,projectId,Number.MAX_SAFE_INTEGER);
  const result = useMemo(
    () => {
      if(!deferred.trim())return;
      const raw=semantic?meaning.result:built?index.search(deferred,{provider:provider||undefined,projectId:projectId||undefined,limit:Number.MAX_SAFE_INTEGER}):undefined;
      if(!raw)return;
      const hits=narrowHits(raw.hits,filter,library.conversationsById,library.items);
      return {hits:hits.slice(0,limit),total:hits.length,partial:'partial' in raw&&raw.partial===true};
    },[semantic,meaning.result,index,built,deferred,provider,projectId,filter,library,limit],
  );

  const scope = SEARCH_ADAPTER === 'conversation-fallback' ? 'Searching conversation titles and text.' : 'Searching conversations, messages and knowledge.';

  const keyOf = (hit: LibraryHit) => JSON.stringify([hit.kind, hit.id]);
  const currentHit = result?.hits.find((h) => keyOf(h) === selected) ?? result?.hits[0];
  return (
    <div className="ys-page ys-search-desk">
      <PageHeader eyebrow="Search" title="Search your library" actions={<AskButton query={text} provider={provider} project={projectId}/>} />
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
          placeholder='Search chats and knowledge or use "exact phrases"'
          value={text}
          hint={semantic?"Meaning search learns related words from your local library.":scope}
          onKeyDown={(e) => {
            if(e.key==='Enter'&&currentHit&&!e.nativeEvent.isComposing){e.preventDefault();location.hash=hitHref(currentHit);return}
            if (!result?.hits.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
            e.preventDefault();
            const index = currentHit ? result.hits.indexOf(currentHit) : -1;
            const next = result.hits[Math.max(0, Math.min(result.hits.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1)))]!;
            setSelected(keyOf(next));
            if (matchMedia('(max-width: 960px)').matches) setSheet(true);
          }}
          onChange={(e) => {setText(e.target.value);setLimit(LIMIT);setSelected('')}}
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

      <div className="ys-query-scope" role="group" aria-label="Filter results">
        {scopes.filter(s=>!semantic||s!=='Titles').map(s=><button type="button" key={s} aria-pressed={filter===s} onClick={()=>{setFilter(s);setLimit(LIMIT);setSelected('')}}>{s}</button>)}
      </div>
      <div className="ys-saved">
        <Button size="sm" aria-pressed={semantic} variant={semantic?'primary':'secondary'} onClick={()=>{if(filter==='Titles')setFilter('All results');setSemantic(!semantic)}}>Search by meaning</Button>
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
              const label = [q.query,q.semantic?'Meaning':'',q.filter&&q.filter!=='All results'?q.filter:'', q.provider ? providerLabel(q.provider) : '', q.projectId ? library.projects.find((p) => p.id === q.projectId)?.name ?? '' : ''].filter(Boolean).join(' · ');
              return (
                <li key={q.id}>
                  <button
                    type="button"
                    className="ys-saved__use"
                    onClick={() => {
                      setText(q.query);
                      setFilter(scopes.find(s=>s===q.filter)??'All results');setSemantic(q.semantic===true);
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
        {result ? (result.total ? `${formatNumber(result.total)} result${result.total === 1 ? '' : 's'}${result.total > limit ? `, showing the first ${limit}` : ''}${result.partial ? '. Nothing has all of these words so these are the closest.' : ''}` : '') : ''}
      </div>

      {semantic && meaning.failed ? (
        <p role="alert">Could not start the local meaning index. Switch off meaning search to use text search.</p>
      ) : !result && deferred.trim() && (semantic || built === 0) ? (
        <p className="ys-muted" role="status">
          Getting your library ready to search…
        </p>
      ) : !result ? (
        <EmptyState icon={<SearchIcon />} title="Find anything you saved" description={`Type to search. ${SEARCH_KINDS.length < 3 ? 'Knowledge items are listed in Knowledge.' : ''}`} />
      ) : result.hits.length ? (
        <div className="ys-search-spread"><ol className="ys-results">
          {result.hits.map((hit) => (
            <li key={keyOf(hit)} className={hit === currentHit ? 'is-previewed' : undefined}>
              <button className="ys-preview-toggle" type="button" aria-label={`Preview ${hit.title}`} aria-pressed={hit === currentHit} onClick={() => {
                setSelected(keyOf(hit));
                if (matchMedia('(max-width: 960px)').matches) setSheet(true);
              }}><PanelRightOpen /></button>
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
          {result.total>limit&&<li><Button onClick={()=>setLimit(limit+LIMIT)}>Show more results</Button></li>}
        </ol>
        {currentHit && <aside className="ys-search-preview" aria-label="Reading preview"><ResultPreview hit={currentHit} /></aside>}
        {sheet && currentHit && <Dialog open onClose={() => setSheet(false)} title="Reading preview" className="ys-preview-sheet"><ResultPreview hit={currentHit} /></Dialog>}
        </div>
      ) : (
        <EmptyState title="No results" description={semantic?"Try a related topic or switch back to text search.":"Try fewer or different words. Search matches word beginnings and small typos."} />
      )}
    </div>
  );
}

function hitHref(hit: LibraryHit): string {
  if (hit.kind === 'item' && hit.itemId) return href({ name: 'knowledge', id: hit.itemId });
  return href({ name: 'conversations', id: hit.conversationId ?? hit.id, messageId: hit.messageId });
}
