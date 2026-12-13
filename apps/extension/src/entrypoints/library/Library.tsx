import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getDb, Repository } from '@yapshelf/core/db';
import { exportAllZip, exportZipName } from '@yapshelf/core/export';
import { ImportError } from '@yapshelf/core/import/files';
import { conversationToMarkdown, markdownFileName } from '@yapshelf/core/markdown';
import { PROVIDER_LABELS, type Conversation } from '@yapshelf/core/schema';
import { ConversationIndex, matchesFilter, type Filter } from '@yapshelf/core/search';
import { downloadBytes, plural } from '../../ui/format';
import { parseImportFile } from '../../ui/importFile';
import { ConfirmDialog, type ConfirmRequest } from './ConfirmDialog';
import { EmptyState } from './EmptyState';
import { ConversationList, type ListItem } from './ConversationList';
import { Reader } from './Reader';

const repo = new Repository();
const PAGE_SIZE = 200;

type Notice = { kind: 'ok' | 'error' | 'info'; text: string } | null;

function idFromHash(): string | null {
  const match = /^#\/c\/(.+)$/.exec(location.hash);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]!);
  } catch {
    return null;
  }
}

function sortKey(c: Conversation): number {
  return c.updatedAt ?? c.savedAt;
}

export function Library() {
  const [library, setLibrary] = useState<{ conversations: Map<string, Conversation>; index: ConversationIndex } | null>(
    null,
  );
  const conversations = library?.conversations ?? null;
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(idFromHash);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState<'import' | 'export' | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const signatureRef = useRef<string>('');
  const fileInput = useRef<HTMLInputElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async (force = false) => {
    const db = getDb();
    const [count, newest] = await Promise.all([db.conversations.count(), db.conversations.orderBy('savedAt').last()]);
    const signature = `${count}:${newest?.savedAt ?? 0}:${newest?.id ?? ''}`;
    if (!force && signature === signatureRef.current) return;
    const all = await repo.all();
    signatureRef.current = signature;
    setLibrary({ conversations: new Map(all.map((c) => [c.id, c])), index: new ConversationIndex(all) });
  }, []);

  useEffect(() => {
    load(true).catch(() => setNotice({ kind: 'error', text: 'Your library could not be opened.' }));
    const refresh = () => {
      if (document.visibilityState === 'visible') void load().catch(() => {});
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [load]);

  useEffect(() => {
    const onHash = () => setSelectedId(idFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
      if (e.key === '/' && !typing) {
        e.preventDefault();
        searchInput.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const changeFilter = (next: Filter) => {
    setFilter(next);
    setLimit(PAGE_SIZE);
  };
  const changeQuery = (next: string) => {
    setQuery(next);
    setLimit(PAGE_SIZE);
  };

  const select = (id: string | null) => {
    setSelectedId(id);
    const hash = id ? `#/c/${encodeURIComponent(id)}` : '';
    history.replaceState(null, '', `${location.pathname}${location.search}${hash}`);
  };

  const counts = useMemo(() => {
    const result: Record<Filter, number> = { all: 0, chatgpt: 0, claude: 0, clips: 0 };
    for (const c of conversations?.values() ?? []) {
      result.all++;
      if (c.kind === 'clip') result.clips++;
      else result[c.provider]++;
    }
    return result;
  }, [conversations]);

  const items: ListItem[] = useMemo(() => {
    if (!library) return [];
    const { conversations, index } = library;
    if (query.trim()) {
      return index
        .search(query, filter)
        .flatMap((hit): ListItem[] => {
          const conversation = conversations.get(hit.id);
          return conversation ? [{ conversation, snippet: hit.snippet, terms: hit.terms }] : [];
        });
    }
    return [...conversations.values()]
      .filter((c) => matchesFilter(c.provider, c.kind, filter))
      .sort((a, b) => sortKey(b) - sortKey(a) || a.title.localeCompare(b.title))
      .map((conversation) => ({ conversation }));
  }, [library, filter, query]);

  const selected = selectedId ? (conversations?.get(selectedId) ?? null) : null;

  const onImport = async (file: File) => {
    setBusy('import');
    setNotice({ kind: 'info', text: `Reading ${file.name}…` });
    try {
      const result = await parseImportFile(file);
      if (result.conversations.length === 0) {
        setNotice({ kind: 'error', text: 'No conversations could be read from that file.' });
        return;
      }
      const summary = await repo.save(result.conversations);
      await load(true);
      const parts = [`${plural(summary.added, 'new conversation')}`];
      if (summary.updated) parts.push(`${summary.updated.toLocaleString()} updated`);
      if (summary.unchanged) parts.push(`${summary.unchanged.toLocaleString()} already up to date`);
      if (result.skipped) parts.push(`${result.skipped.toLocaleString()} skipped because they were empty or unreadable`);
      setNotice({ kind: 'ok', text: `Import finished: ${parts.join(', ')}.` });
    } catch (error) {
      setNotice({
        kind: 'error',
        text: error instanceof ImportError ? error.message : 'Import failed. Your browser may be out of storage space.',
      });
    } finally {
      setBusy(null);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const onExportAll = () => {
    if (!conversations?.size) return;
    setBusy('export');
    // Let the button state paint before the synchronous zip work.
    setTimeout(() => {
      try {
        downloadBytes(exportAllZip([...conversations.values()]), exportZipName(), 'application/zip');
        setNotice({ kind: 'ok', text: `Exported ${plural(conversations.size, 'conversation')}.` });
      } catch {
        setNotice({ kind: 'error', text: 'Export failed.' });
      } finally {
        setBusy(null);
      }
    }, 30);
  };

  const onDelete = (c: Conversation) =>
    setConfirm({
      title: 'Delete this conversation?',
      body: `"${c.title}" will be removed from Threadkeep. The original on ${PROVIDER_LABELS[c.provider]} is not affected.`,
      action: 'Delete',
      run: async () => {
        await repo.delete([c.id]);
        setLibrary((prev) => {
          if (!prev) return prev;
          const next = new Map(prev.conversations);
          next.delete(c.id);
          prev.index.remove(c.id);
          return { conversations: next, index: prev.index };
        });
        select(null);
        setNotice({ kind: 'ok', text: 'Conversation deleted.' });
      },
    });

  const onDeleteAll = () =>
    setConfirm({
      title: 'Delete everything?',
      body: `All ${plural(counts.all, 'saved item')} will be removed from this browser. Export first if you want a copy. Your chats on ChatGPT and Claude are not affected.`,
      action: 'Delete everything',
      run: async () => {
        await repo.clear();
        await load(true);
        select(null);
        setNotice({ kind: 'ok', text: 'Everything was deleted.' });
      },
    });

  const filters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'chatgpt', label: 'ChatGPT' },
    { id: 'claude', label: 'Claude' },
    { id: 'clips', label: 'Clips' },
  ];

  let main: ReactNode;
  if (conversations === null) {
    main = <p className="muted pad">Loading your library…</p>;
  } else if (conversations.size === 0) {
    main = <EmptyState onImport={() => fileInput.current?.click()} />;
  } else {
    main = (
      <div className="panes">
        <ConversationList
          items={items.slice(0, limit)}
          total={items.length}
          selectedId={selectedId}
          query={query}
          onSelect={select}
          onShowMore={() => setLimit((l) => l + PAGE_SIZE)}
        />
        <Reader
          conversation={selected}
          onDelete={onDelete}
          onDownload={(c) => downloadBytes(conversationToMarkdown(c), markdownFileName(c), 'text/markdown')}
          onCopied={(ok) =>
            setNotice(ok ? { kind: 'ok', text: 'Copied as Markdown.' } : { kind: 'error', text: 'Copying failed.' })
          }
        />
      </div>
    );
  }

  return (
    <div className="library">
      <aside className="sidebar">
        <div className="logo">
          <img src="/icon/48.png" alt="" />
          Threadkeep
        </div>
        <nav aria-label="Filter">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`filter ${filter === f.id ? 'active' : ''}`}
              aria-pressed={filter === f.id}
              onClick={() => changeFilter(f.id)}
              data-testid={`filter-${f.id}`}
            >
              <span>{f.label}</span>
              <span className="filter-count">{counts[f.id].toLocaleString()}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-actions">
          <input
            ref={fileInput}
            type="file"
            accept=".zip,.json,application/zip,application/json"
            className="visually-hidden"
            data-testid="import-input"
            aria-label="Import a ChatGPT or Claude export"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onImport(file);
            }}
          />
          <button type="button" className="btn btn-primary" disabled={busy !== null} onClick={() => fileInput.current?.click()}>
            {busy === 'import' ? 'Importing…' : 'Import export file'}
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy !== null || !conversations?.size}
            onClick={onExportAll}
            data-testid="export-all"
          >
            {busy === 'export' ? 'Exporting…' : 'Export all (.zip)'}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy !== null || !conversations?.size}
            onClick={onDeleteAll}
            data-testid="delete-all"
          >
            Delete everything
          </button>
        </div>
        <p className="faint privacy-note">
          Everything is stored in this browser only. Nothing is uploaded.
        </p>
      </aside>

      <section className="content">
        <div className="toolbar">
          <label className="search">
            <span className="visually-hidden">Search conversations</span>
            <input
              ref={searchInput}
              type="search"
              placeholder="Search all conversations   ( / )"
              value={query}
              onChange={(e) => changeQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') changeQuery('');
              }}
              data-testid="search"
            />
          </label>
        </div>
        {notice && (
          <div
            className={`notice banner ${notice.kind === 'ok' ? 'notice-ok' : notice.kind === 'error' ? 'notice-error' : ''}`}
            role={notice.kind === 'error' ? 'alert' : 'status'}
            data-testid="notice"
          >
            <span>{notice.text}</span>
            <button type="button" className="link-btn" onClick={() => setNotice(null)} aria-label="Dismiss">
              ×
            </button>
          </div>
        )}
        {main}
      </section>

      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
