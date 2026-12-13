import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Dexie, { type ObservabilitySet } from 'dexie';
import { browser } from 'wxt/browser';
import { DB_NAME, getDb, Repository } from '@yapshelf/core/db';
import { exportAllZip, exportZipName } from '@yapshelf/core/export';
import { ImportError, makeBackup } from '@yapshelf/core/import/files';
import { conversationToMarkdown, markdownFileName } from '@yapshelf/core/markdown';
import {
  ModelValidationError,
  type KnowledgeItem,
  type KnowledgeType,
  type Project,
  type ProjectConversation,
} from '@yapshelf/core/model';
import { PROVIDER_LABELS, type Conversation } from '@yapshelf/core/schema';
import { ConversationIndex, matchesFilter, type Filter } from '@yapshelf/core/search';
import { LibraryView } from '@yapshelf/core/snapshot';
import { browserDirectoryPicker, FolderSync as ExtensionFolderSync } from '@yapshelf/workspace/sync/folder';
import { dexieSyncStore, SyncSettingsDB } from '@yapshelf/workspace/sync/store';
import { downloadBytes, plural } from '../../ui/format';
import { parseImportFile } from '../../ui/importFile';
import { recordBackup } from '../../ui/prefs';
import { ConfirmDialog, type ConfirmRequest } from './ConfirmDialog';
import { ConversationList, type ListItem } from './ConversationList';
import { EmptyState } from './EmptyState';
import { ProjectHeader } from './ProjectHeader';
import { ProjectsNav } from './ProjectsNav';
import { Reader } from './Reader';
import { parseRoute, routeHash, type Route } from './route';
import { Settings } from './Settings';

const repo = new Repository();
const markBackup = (at: number) => void recordBackup(browser.storage.local, at).catch(() => {});
const folderSync = new ExtensionFolderSync({
  repo,
  store: dexieSyncStore(new SyncSettingsDB('yapshelf-extension')),
  pickDirectory: browserDirectoryPicker(window),
  onSynced: markBackup,
});

const PAGE_SIZE = 200;
const FOLDER_POLL_MS = 60_000;
/** Change keys for the library database; the extension's own settings database is ignored. */
const LIBRARY_KEY_PREFIX = `idb://${DB_NAME}/`;
const HOME: Route = { view: 'library', conversationId: null, messageId: null };

type Notice = { kind: 'ok' | 'error' | 'info'; text: string } | null;
type Focus = { messageId: string; key: number } | null;

interface Extras {
  projects: Project[];
  links: ProjectConversation[];
  items: KnowledgeItem[];
}

interface Loaded {
  /** Present when the conversations changed since the last load. */
  library?: { signature: string; conversations: Map<string, Conversation>; index: ConversationIndex };
  extras: Extras;
}

async function fetchExtras(): Promise<Extras> {
  const [projects, links, items] = await Promise.all([
    repo.listProjects({ includeArchived: true }),
    getDb().projectConversations.toArray(),
    repo.listItems({ includeSuperseded: true }),
  ]);
  return { projects, links, items };
}

/** Reads the library. Pass the last signature to skip re-reading unchanged conversations. */
async function fetchLibrary(lastSignature: string | null): Promise<Loaded> {
  const db = getDb();
  const [count, newest] = await Promise.all([db.conversations.count(), db.conversations.orderBy('savedAt').last()]);
  const signature = `${count}:${newest?.savedAt ?? 0}:${newest?.id ?? ''}`;
  const extras = await fetchExtras();
  if (signature === lastSignature) return { extras };
  const all = await repo.all();
  return {
    library: { signature, conversations: new Map(all.map((c) => [c.id, c])), index: new ConversationIndex(all) },
    extras,
  };
}

function sortKey(c: Conversation): number {
  return c.updatedAt ?? c.savedAt;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function problem(error: unknown, fallback: string): string {
  return error instanceof ModelValidationError ? error.message : fallback;
}

function initialFocus(): Focus {
  const route = parseRoute(location.hash);
  return route.view === 'library' && route.messageId ? { messageId: route.messageId, key: 0 } : null;
}

export function Library() {
  const [library, setLibrary] = useState<{ conversations: Map<string, Conversation>; index: ConversationIndex } | null>(
    null,
  );
  const conversations = library?.conversations ?? null;
  const [extras, setExtras] = useState<Extras>({ projects: [], links: [], items: [] });
  const [filter, setFilter] = useState<Filter>('all');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [query, setQuery] = useState('');
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash));
  const [focus, setFocus] = useState<Focus>(initialFocus);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState<'import' | 'export' | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [version, setVersion] = useState(0);
  const signatureRef = useRef<string>('');
  const fileInput = useRef<HTMLInputElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  const applyExtras = useCallback((next: Extras) => setExtras(next), []);
  const loadExtras = useCallback(async () => applyExtras(await fetchExtras()), [applyExtras]);

  const apply = useCallback((loaded: Loaded) => {
    if (loaded.library) {
      signatureRef.current = loaded.library.signature;
      setLibrary({ conversations: loaded.library.conversations, index: loaded.library.index });
    }
    setExtras(loaded.extras);
    setVersion((v) => v + 1);
  }, []);

  /** Reloads; conversations are only re-read and re-indexed when they changed (or when forced). */
  const load = useCallback(
    async (force = false) => apply(await fetchLibrary(force ? null : signatureRef.current)),
    [apply],
  );

  useEffect(() => {
    let live = true;
    fetchLibrary(null).then(
      (loaded) => {
        if (live) apply(loaded);
      },
      () => {
        if (live) setNotice({ kind: 'error', text: 'Your library could not be opened.' });
      },
    );
    const refresh = () => {
      if (document.visibilityState === 'visible') void load().catch(() => {});
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    // Changes made anywhere in the extension (popup, a chat page, this tab) reload the
    // library and schedule a folder sync.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onMutated = (parts: ObservabilitySet) => {
      if (!Object.keys(parts).some((key) => key.startsWith(LIBRARY_KEY_PREFIX))) return;
      clearTimeout(timer);
      timer = setTimeout(() => void load().catch(() => {}), 300);
      folderSync.schedule();
    };
    Dexie.on('storagemutated', onMutated);
    void folderSync.syncIfAllowed().catch(() => {});
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') void folderSync.syncIfAllowed().catch(() => {});
    }, FOLDER_POLL_MS);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      Dexie.on.storagemutated.unsubscribe(onMutated);
      clearTimeout(timer);
      clearInterval(poll);
    };
  }, [apply, load]);

  useEffect(() => {
    const onHash = () => {
      const next = parseRoute(location.hash);
      setRoute(next);
      if (next.view === 'library' && next.messageId) {
        const messageId = next.messageId;
        setFocus((f) => ({ messageId, key: (f?.key ?? 0) + 1 }));
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing =
        target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable;
      if (e.key === '/' && !typing) {
        e.preventDefault();
        searchInput.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const navigate = (next: Route) => {
    setRoute(next);
    history.replaceState(null, '', `${location.pathname}${location.search}${routeHash(next)}`);
  };
  const select = (id: string | null) => navigate({ view: 'library', conversationId: id, messageId: null });
  const selectedId = route.view === 'library' ? route.conversationId : null;

  const changeFilter = (next: Filter) => {
    setFilter(next);
    setLimit(PAGE_SIZE);
  };
  const changeProject = (next: string | null) => {
    setProjectId(next);
    setLimit(PAGE_SIZE);
    if (route.view === 'settings') navigate(HOME);
  };
  const changeQuery = (next: string) => {
    setQuery(next);
    setLimit(PAGE_SIZE);
  };

  const view = useMemo(
    () =>
      new LibraryView({
        conversations: conversations ? [...conversations.values()] : [],
        projects: extras.projects,
        projectConversations: extras.links,
        items: extras.items,
        memoryRevisions: [],
      }),
    [conversations, extras],
  );

  const projectCounts = useMemo(
    () => new Map(extras.projects.map((p) => [p.id, view.conversationIdsFor(p.id).length])),
    [extras.projects, view],
  );
  const selectedProject = projectId ? (extras.projects.find((p) => p.id === projectId) ?? null) : null;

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
    const inProject = selectedProject ? new Set(view.conversationIdsFor(selectedProject.id)) : null;
    const keep = (id: string) => !inProject || inProject.has(id);
    if (query.trim()) {
      return index.search(query, filter).flatMap((hit): ListItem[] => {
        const conversation = conversations.get(hit.id);
        return conversation && keep(conversation.id) ? [{ conversation, snippet: hit.snippet, terms: hit.terms }] : [];
      });
    }
    return [...conversations.values()]
      .filter((c) => matchesFilter(c.provider, c.kind, filter) && keep(c.id))
      .sort((a, b) => sortKey(b) - sortKey(a) || a.title.localeCompare(b.title))
      .map((conversation) => ({ conversation }));
  }, [library, filter, query, selectedProject, view]);

  const selected = selectedId ? (conversations?.get(selectedId) ?? null) : null;
  const selectedItems = useMemo(
    () => (selected ? extras.items.filter((i) => i.conversationId === selected.id) : []),
    [extras.items, selected],
  );
  const selectedProjectIds = selected ? view.projectIdsFor(selected.id) : [];
  const chipProjects = extras.projects.filter((p) => p.archivedAt === undefined || selectedProjectIds.includes(p.id));

  /** Runs a change and reloads; a failure becomes a notice. */
  const change = async (work: () => Promise<unknown>, done?: string, failed = 'That did not work. Try again.') => {
    try {
      await work();
      await load();
      if (done) setNotice({ kind: 'ok', text: done });
    } catch (error) {
      setNotice({ kind: 'error', text: problem(error, failed) });
    }
  };

  // Import and export ----------------------------------------------------------------

  const onImport = async (file: File) => {
    setBusy('import');
    setNotice({ kind: 'info', text: `Reading ${file.name}…` });
    try {
      const result = await parseImportFile(file);
      const extraCount = result.extras ? result.extras.projects.length + result.extras.items.length : 0;
      if (result.conversations.length === 0 && extraCount === 0) {
        setNotice({ kind: 'error', text: 'No conversations could be read from that file.' });
        return;
      }
      const summary = await repo.save(result.conversations);
      // Projects, highlights and memory from a YapShelf backup go in after their conversations.
      const merged = result.extras ? await repo.mergeExtras(result.extras) : null;
      await load(true);
      const parts = [`${plural(summary.added, 'new conversation')}`];
      if (summary.updated) parts.push(`${summary.updated.toLocaleString()} updated`);
      if (summary.unchanged) parts.push(`${summary.unchanged.toLocaleString()} already up to date`);
      if (merged && (merged.projects || merged.items)) {
        parts.push(
          `${plural(merged.projects, 'project')} and ${plural(merged.items, 'highlight or note', 'highlights and notes')} restored`,
        );
      }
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
    const total = conversations.size;
    setBusy('export');
    // Let the button state paint before the synchronous zip work.
    setTimeout(() => {
      void (async () => {
        try {
          downloadBytes(exportAllZip(await repo.snapshot()), exportZipName(), 'application/zip');
          markBackup(Date.now());
          setNotice({ kind: 'ok', text: `Exported ${plural(total, 'conversation')}.` });
          setVersion((v) => v + 1);
        } catch {
          setNotice({ kind: 'error', text: 'Export failed.' });
        } finally {
          setBusy(null);
        }
      })();
    }, 30);
  };

  const onDownloadBackup = () => {
    setBusy('export');
    void (async () => {
      try {
        const backup = makeBackup(await repo.snapshot());
        downloadBytes(JSON.stringify(backup), `yapshelf-backup-${today()}.json`, 'application/json');
        markBackup(Date.now());
        setNotice({ kind: 'ok', text: `Backup downloaded with ${plural(backup.conversations.length, 'conversation')}.` });
        setVersion((v) => v + 1);
      } catch {
        setNotice({ kind: 'error', text: 'The backup could not be made.' });
      } finally {
        setBusy(null);
      }
    })();
  };

  // Deleting -------------------------------------------------------------------------

  const onDelete = (c: Conversation) =>
    setConfirm({
      title: 'Delete this conversation?',
      body: `"${c.title}" will be removed from YapShelf. The original on ${PROVIDER_LABELS[c.provider]} is not affected.`,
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
        await loadExtras();
        select(null);
        setNotice({ kind: 'ok', text: 'Conversation deleted.' });
      },
    });

  const onDeleteAll = () =>
    setConfirm({
      title: 'Delete everything?',
      body: `All ${plural(counts.all, 'saved item')}, with every project, highlight and note, will be removed from this browser. Download a backup first if you want a copy. Your chats on ChatGPT and Claude are not affected.`,
      action: 'Delete everything',
      run: async () => {
        await repo.clear();
        await load(true);
        setProjectId(null);
        select(null);
        setNotice({ kind: 'ok', text: 'Everything was deleted.' });
      },
    });

  // Projects and highlights ----------------------------------------------------------

  const onCreateProject = async (name: string): Promise<string | null> => {
    try {
      const project = await repo.createProject({ name });
      await load();
      setProjectId(project.id);
      return null;
    } catch (error) {
      return problem(error, 'The project could not be created.');
    }
  };

  const onRenameProject = async (name: string): Promise<string | null> => {
    if (!selectedProject) return null;
    try {
      await repo.updateProject(selectedProject.id, { name });
      await load();
      return null;
    } catch (error) {
      return problem(error, 'The project could not be renamed.');
    }
  };

  const onDeleteProject = (project: Project) =>
    setConfirm({
      title: `Delete the project "${project.name}"?`,
      body: 'Its conversations stay in your library. The project and its memory are removed.',
      action: 'Delete project',
      option: { label: 'Keep its highlights and notes with their conversations', defaultChecked: true },
      run: async (keep) => {
        await repo.deleteProject(project.id, { deleteItems: !keep });
        setProjectId(null);
        await load();
        setNotice({
          kind: 'ok',
          text: keep ? 'Project deleted. Its highlights and notes were kept.' : 'Project and its highlights deleted.',
        });
      },
    });

  const onDeleteItem = (item: KnowledgeItem) =>
    setConfirm({
      title: 'Delete this highlight?',
      body: `"${item.title}" will be removed. The conversation is not changed.`,
      action: 'Delete',
      run: async () => {
        await repo.deleteItem(item.id);
        await load();
      },
    });

  const onJump = (messageId: string) => {
    if (!selected) return;
    navigate({ view: 'library', conversationId: selected.id, messageId });
    setFocus((f) => ({ messageId, key: (f?.key ?? 0) + 1 }));
  };

  const onToggleProject = (id: string, on: boolean) => {
    if (!selected) return;
    const ids = [selected.id];
    void change(() => (on ? repo.assign(id, ids) : repo.unassign(id, ids)), undefined, 'The project could not be changed.');
  };

  // Layout ---------------------------------------------------------------------------

  const filters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'chatgpt', label: 'ChatGPT' },
    { id: 'claude', label: 'Claude' },
    { id: 'clips', label: 'Clips' },
  ];

  let main: ReactNode;
  if (route.view === 'settings') {
    main = (
      <Settings
        conversationCount={counts.all}
        busy={busy !== null}
        version={version}
        folderSync={folderSync}
        onExportAll={onExportAll}
        onDownloadBackup={onDownloadBackup}
        onImport={() => fileInput.current?.click()}
      />
    );
  } else if (conversations === null) {
    main = <p className="muted pad">Loading your library…</p>;
  } else if (conversations.size === 0) {
    main = <EmptyState onImport={() => fileInput.current?.click()} />;
  } else {
    main = (
      <div className="panes">
        <div className="list-column">
          {selectedProject && (
            <ProjectHeader
              key={selectedProject.id}
              project={selectedProject}
              conversationCount={projectCounts.get(selectedProject.id) ?? 0}
              itemCount={view.itemsFor(selectedProject.id).length}
              onRename={onRenameProject}
              onArchive={(archived) =>
                void change(
                  () => repo.setArchived(selectedProject.id, archived),
                  archived ? 'Project archived.' : 'Project restored.',
                )
              }
              onDelete={() => onDeleteProject(selectedProject)}
              onClose={() => changeProject(null)}
            />
          )}
          <ConversationList
            items={items.slice(0, limit)}
            total={items.length}
            selectedId={selectedId}
            query={query}
            onSelect={select}
            onShowMore={() => setLimit((l) => l + PAGE_SIZE)}
          />
        </div>
        <Reader
          conversation={selected}
          items={selectedItems}
          projects={chipProjects}
          projectIds={selectedProjectIds}
          focus={focus}
          onDelete={onDelete}
          onDownload={(c) => downloadBytes(conversationToMarkdown(c), markdownFileName(c), 'text/markdown')}
          onCopied={(ok) =>
            setNotice(ok ? { kind: 'ok', text: 'Copied as Markdown.' } : { kind: 'error', text: 'Copying failed.' })
          }
          onToggleProject={onToggleProject}
          onJump={onJump}
          onChangeItemType={(item, type: KnowledgeType) => void change(() => repo.updateItem(item.id, { type }))}
          onDeleteItem={onDeleteItem}
        />
      </div>
    );
  }

  return (
    <div className="library">
      <aside className="sidebar">
        <div className="logo">
          <img src="/icon/48.png" alt="" />
          YapShelf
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
        <ProjectsNav
          projects={extras.projects}
          counts={projectCounts}
          selectedId={projectId}
          showArchived={showArchived}
          onSelect={changeProject}
          onCreate={onCreateProject}
          onToggleArchived={() => setShowArchived((s) => !s)}
        />
        <div className="sidebar-actions">
          <input
            ref={fileInput}
            type="file"
            accept=".zip,.json,application/zip,application/json"
            className="visually-hidden"
            data-testid="import-input"
            aria-label="Import a ChatGPT or Claude export, or a YapShelf backup"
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
            className="btn"
            aria-pressed={route.view === 'settings'}
            onClick={() => navigate(route.view === 'settings' ? HOME : { view: 'settings' })}
            data-testid="open-settings"
          >
            {route.view === 'settings' ? 'Back to conversations' : 'Backup and sync'}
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
        <p className="faint privacy-note">Everything is stored in this browser only. Nothing is uploaded.</p>
      </aside>

      <section className="content">
        {route.view === 'library' && (
          <div className="toolbar">
            <label className="search">
              <span className="visually-hidden">Search conversations</span>
              <input
                ref={searchInput}
                type="search"
                placeholder={selectedProject ? `Search in ${selectedProject.name}   ( / )` : 'Search all conversations   ( / )'}
                value={query}
                onChange={(e) => changeQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') changeQuery('');
                }}
                data-testid="search"
              />
            </label>
          </div>
        )}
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
