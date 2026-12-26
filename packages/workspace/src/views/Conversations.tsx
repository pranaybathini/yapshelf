import { ExtractSelection } from "../components/ExtractSelection";
import {RecoveryButton} from '../components/Recovery';
import { Button, Checkbox, ConfirmDialog, ContextMenu, EmptyState, Dialog, Input, Menu, Select, VirtualListbox, type MenuItem } from '@yapshelf/ui';
import { PROVIDERS, type Conversation } from '@yapshelf/core/schema';
import { isEmptyFilter, matchesFolder, NO_PROJECT } from '@yapshelf/core/folders';
import type { FolderFilter } from '@yapshelf/core/model';
import { ArrowDownWideNarrow, Folder, MessagesSquare, Archive, BookOpen, Copy, FolderHeart, Download, ExternalLink, FolderPlus, Highlighter, Star, Tag, Trash2, Pencil, X } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { ProjectDot, SourceSpine } from '../components/common';
import { TagDialog } from '../components/TagDialog';
import { useActions, useBackend, useLibrary, useView } from '../context';
import { useKept } from '../data/kept';
import { conversationTime } from '../data/store';
import { formatDate, formatNumber, plural, providerLabel } from '../format';
import { siteNames } from '@yapshelf/core/hosts';
import { href, navigate } from '../router';
import { Reader } from './Reader';

export const ROW_HEIGHT = 64;
/** Extra height for the row that starts a date group, which carries the group's label. */
export const GROUP_HEIGHT = 44;

type Sort = 'updated' | 'saved' | 'title' | 'messages';
const SORTS: { value: Sort; label: string }[] = [
  { value: 'updated', label: 'Recently updated' },
  { value: 'saved', label: 'Recently saved' },
  { value: 'title', label: 'Title A to Z' },
  { value: 'messages', label: 'Longest first' },
];

/** The label of the date group a timestamp belongs to. */
export function groupLabel(ms: number, now = new Date()): string {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const day = 86_400_000;
  const diff = Math.round((startOfDay(now) - startOfDay(new Date(ms))) / day);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return 'Earlier this week';
  if (diff < 30) return 'Earlier this month';
  const d = new Date(ms);
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString(undefined, sameYear ? { month: 'long' } : { month: 'long', year: 'numeric' });
}

interface Entry {
  c: Conversation;
  /** Set on the first row of a group. */
  group?: string;
}

export function ConversationsView({ selectedId, messageId, tag, folder }: { selectedId?: string; messageId?: string; tag?: string; folder?: string }) {
  const library = useLibrary();
  const selected = selectedId ? library.conversationsById.get(selectedId) : undefined;

  if (selected) return <Reader key={selected.id} conversation={selected} messageId={messageId} />;
  if (selectedId) {
    return (
      <div className="ys-page">
        <EmptyState title="Not in your library" description="This conversation was deleted or has not been saved here." action={<a href="#/conversations">Back to conversations</a>} />
      </div>
    );
  }
  // A new tag or folder in the address starts the list over with that filter.
  return <Library key={`${folder ?? ''}|${tag ?? ''}`} initialTag={tag} folderId={folder} />;
}

function Library({ initialTag, folderId }: { initialTag?: string; folderId?: string }) {
  const library = useLibrary();
  const view = useView();
  const actions = useActions();
  const backend = useBackend();
  const kept = useKept();
  const folder = folderId ? library.folders.find((f) => f.id === folderId) : undefined;
  const [filter, setFilterState] = useState<FolderFilter>(() => ({ ...(folder?.filter ?? {}), ...(initialTag ? { tag: initialTag } : {}) }));
  const setFilter = (patch: Partial<FolderFilter>) =>
    setFilterState((f) => {
      const next = { ...f, ...patch };
      for (const k of Object.keys(next) as (keyof FolderFilter)[]) if (next[k] === undefined || next[k] === '' || next[k] === false) delete next[k];
      return next;
    });
  const [tagging, setTagging] = useState<string[]>();
  // The folder may arrive a moment after the address does (it was just saved), so its filters are
  // applied the first time it is seen rather than only when the page opens.
  const [appliedFolder, setAppliedFolder] = useState(folder?.id);
  if (folder && appliedFolder !== folder.id) {
    setAppliedFolder(folder.id);
    setFilterState({ ...folder.filter, ...(initialTag ? { tag: initialTag } : {}) });
  }
  const [folderDialog, setFolderDialog] = useState<'new' | 'rename'>();
  const [sort, setSort] = useState<Sort>('updated');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [menu, setMenu] = useState<{ at: { x: number; y: number }; c: Conversation }>();
  const [confirmDelete, setConfirmDelete] = useState<string[]>();

  const projects = library.projects.filter((p) => !p.archivedAt);

  const entries = useMemo<Entry[]>(() => {
    const ctx = { meta: kept.meta, projectsOf: (id: string) => view.projectIdsFor(id), itemsOf: (id: string) => library.itemsByConversation.get(id) ?? [] };
    const list = library.conversations.filter((c) => matchesFolder(c, filter, ctx));
    const sorted = [...list];
    if (sort === 'saved') sorted.sort((a, b) => b.savedAt - a.savedAt);
    else if (sort === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
    else if (sort === 'messages') sorted.sort((a, b) => b.messages.length - a.messages.length);
    // 'updated' is the store's own order.
    const dated = sort === 'updated' || sort === 'saved';
    let last = '';
    return sorted.map((c) => {
      if (!dated) return { c };
      const g = groupLabel(sort === 'saved' ? c.savedAt : conversationTime(c));
      const entry = { c, group: g !== last ? g : undefined };
      last = g;
      return entry;
    });
  }, [library.conversations, library.itemsByConversation, view, kept, filter, sort]);

  const heightOf = useCallback((i: number) => ROW_HEIGHT + (entries[i]?.group ? GROUP_HEIGHT : 0), [entries]);
  const shelf = filter.archived ? 'archived' : 'active';
  const archivedCount = useMemo(() => [...kept.meta.values()].filter((m) => m.archivedAt !== undefined && library.conversationsById.has(m.conversationId)).length, [kept.meta, library.conversationsById]);
  // Archived conversations are not on this shelf, so they are not part of its total.
  const total = library.conversations.length - (shelf === 'active' ? archivedCount : 0);
  const filtered = entries.length !== total;

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const pickedIds = [...picked].filter((id) => library.conversationsById.has(id));

  const rowMenu = (c: Conversation): MenuItem[] => [
    { id: 'open', label: 'Open', icon: <BookOpen />, onSelect: () => navigate({ name: 'conversations', id: c.id }) },
    { id: 'fav', label: kept.isFavorite(c.id) ? 'Remove from favourites' : 'Add to favourites', icon: <Star />, onSelect: () => kept.toggleFavorite(c.id) },
    { id: 'tag', label: 'Add tag…', icon: <Tag />, onSelect: () => setTagging([c.id]) },
    { id: 'archive', label: kept.isArchived(c.id) ? 'Restore from archive' : 'Archive', icon: <Archive />, onSelect: () => void actions.archiveConversations([c.id], !kept.isArchived(c.id)).catch(() => undefined) },
    { id: 'select', label: picked.has(c.id) ? 'Deselect' : 'Select', icon: <Highlighter />, onSelect: () => toggle(c.id) },
    ...(c.url ? [{ id: 'orig', label: 'Open original', icon: <ExternalLink />, onSelect: () => backend.openExternal(c.url!) }] : []),
    { id: 'copy', label: 'Copy as Markdown', icon: <Copy />, separatorBefore: true, onSelect: () => void actions.copyMarkdown(c).catch(() => undefined) },
    { id: 'export', label: 'Export…', icon: <Download />, onSelect: () => navigate({ name: 'export', ids: [c.id] }) },
    { id: 'delete', label: 'Delete…', icon: <Trash2 />, danger: true, separatorBefore: true, onSelect: () => setConfirmDelete([c.id]) },
  ];

  // The same elements on the empty page and above the list, so an open recovery window survives the first save.
  const titlebar = (count?: string) => (
    <div className="ys-library__titlebar">
      <h1 className="ys-library__title">Library</h1>
      <p className="ys-library__count" aria-live="polite">
        {count}
      </p>
      <div className="ys-library__recovery">
        <RecoveryButton />
      </div>
    </div>
  );

  if (!library.conversations.length) {
    return (
      <div className="ys-page">
        <header className="ys-library__head">{titlebar()}</header>
        <EmptyState
          icon={<BookOpen />}
          title="No conversations yet"
          description={`Save a chat from ${siteNames('or')} with the extension or import the export file that ChatGPT or Claude sends you.`}
          action={<a className="ys-button ys-button--primary ys-button--md" href={href({ name: 'settings' })}>Import an export</a>}
        />
      </div>
    );
  }

  return (
    <div className="ys-library">
      <header className="ys-library__head">
        {titlebar(filtered ? `${formatNumber(entries.length)} of ${formatNumber(total)}` : plural(total, 'conversation'))}
        <div className="ys-library__tools">
          <Input label="Filter by title" hideLabel placeholder="Filter by title" type="search" value={filter.text ?? ''} onChange={(e) => setFilter({ text: e.target.value })} />
          <Select icon={<ArrowDownWideNarrow />} label="Sort by" hideLabel value={sort} onChange={(e) => setSort(e.target.value as Sort)} options={SORTS} />
          <Select
            icon={<MessagesSquare />} label="Source"
            hideLabel
            value={filter.provider ?? 'all'}
            onChange={(e) => setFilter({ provider: e.target.value === 'all' ? undefined : (e.target.value as FolderFilter['provider']) })}
            options={[{ value: 'all', label: 'All sources' }, ...PROVIDERS.map((p) => ({ value: p, label: providerLabel(p) })), { value: 'clips', label: 'Clips' }]}
          />
          <Select
            icon={<Folder />} label="Project"
            hideLabel
            value={filter.projectId ?? ''}
            onChange={(e) => setFilter({ projectId: e.target.value })}
            options={[{ value: '', label: 'Any project' }, { value: NO_PROJECT, label: 'No project' }, ...projects.map((p) => ({ value: p.id, label: p.name }))]}
          />
        </div>
        <div className="ys-library__toggles">
          <Checkbox label="Has highlights" checked={Boolean(filter.withHighlights)} onChange={(e) => setFilter({ withHighlights: e.target.checked })} />
          <Checkbox label="Favourites" checked={Boolean(filter.favorites)} onChange={(e) => setFilter({ favorites: e.target.checked })} />
          <Checkbox label={`Archived (${archivedCount})`} checked={shelf === 'archived'} onChange={(e) => setFilter({ archived: e.target.checked })} />
          {kept.tags.length ? (
            <Select icon={<Tag />} label="Tag" hideLabel value={filter.tag ?? ''} onChange={(e) => setFilter({ tag: e.target.value })} options={[{ value: '', label: 'Any tag' }, ...kept.tags.map((t) => ({ value: t.tag, label: `#${t.tag} (${t.count})` }))]} />
          ) : null}
          <span className="ys-library__hint">Press X to select a row. Right-click for more.</span>
        </div>
        <div className="ys-folders" role="group" aria-label="Saved folders">
          <FolderHeart aria-hidden="true" className="ys-inline-icon" />
          {library.folders.length ? (
            library.folders.map((f) => (
              <a key={f.id} className="ys-folder" href={href({ name: 'conversations', folder: f.id })} aria-current={folder?.id === f.id ? 'true' : undefined}>
                {f.name}
              </a>
            ))
          ) : (
            <span className="ys-muted ys-small">Filter the list, then save it as a folder that keeps itself up to date.</span>
          )}
          {folder ? (
            <>
              <Button size="sm" variant="ghost" icon={<Pencil />} onClick={() => setFolderDialog('rename')}>
                Rename
              </Button>
              <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => void actions.deleteFolder(folder.id).then(() => navigate({ name: 'conversations' })).catch(() => undefined)}>
                Delete folder
              </Button>
              <Button size="sm" variant="secondary" disabled={JSON.stringify(folder.filter) === JSON.stringify(filter)} onClick={() => void actions.updateFolder(folder.id, filter).catch(() => undefined)}>
                Update folder
              </Button>
            </>
          ) : (
            <Button size="sm" variant="secondary" disabled={isEmptyFilter(filter)} onClick={() => setFolderDialog('new')}>
              Save as folder
            </Button>
          )}
        </div>
        {pickedIds.length ? (
          <div className="ys-bulkbar" role="region" aria-label="Selected conversations">
            <span className="ys-bulkbar__count">{plural(pickedIds.length, 'conversation')} selected</span>
            <ExtractSelection conversations={pickedIds.map(id => library.conversationsById.get(id)!)} />
            <Menu
              label="Add selected to a project"
              items={projects.map((p) => ({
                id: p.id,
                label: p.name,
                onSelect: () => void actions.assign(p.id, pickedIds).then(() => setPicked(new Set())).catch(() => undefined),
              }))}
              emptyText="Create a project first"
              renderTrigger={(props) => (
                <Button {...props} size="sm" icon={<FolderPlus />}>
                  Add to project
                </Button>
              )}
            />
            <Button size="sm" icon={<Star />} onClick={() => void actions.setFavorite(pickedIds, true).then(() => setPicked(new Set())).catch(() => undefined)}>
              Favourite
            </Button>
            <Button size="sm" icon={<Tag />} onClick={() => setTagging(pickedIds)}>
              Tag
            </Button>
            <Button size="sm" icon={<Archive />} onClick={() => void actions.archiveConversations(pickedIds, shelf === 'active').then(() => setPicked(new Set())).catch(() => undefined)}>
              {shelf === 'active' ? 'Archive' : 'Restore'}
            </Button>
            <Button size="sm" icon={<Copy />} onClick={() => navigate({ name: 'context', ids: pickedIds })}>
              Context
            </Button>
            <Button size="sm" icon={<Download />} onClick={() => navigate({ name: 'export', ids: pickedIds })}>
              Export
            </Button>
            <Button size="sm" variant="danger" icon={<Trash2 />} onClick={() => setConfirmDelete(pickedIds)}>
              Delete
            </Button>
            <Button size="sm" variant="ghost" icon={<X />} onClick={() => setPicked(new Set())}>
              Clear
            </Button>
          </div>
        ) : null}
      </header>

      {entries.length ? (
        <VirtualListbox
          className="ys-library__list"
          label="Conversations"
          count={entries.length}
          rowHeight={heightOf}
          getKey={(i) => entries[i]!.c.id}
          onActivate={(i) => navigate({ name: 'conversations', id: entries[i]!.c.id })}
          onToggleSelect={(i) => toggle(entries[i]!.c.id)}
          isChecked={(i) => picked.has(entries[i]!.c.id)}
          renderRow={(i) => {
            const entry = entries[i]!;
            return (
              <ConversationRow
                conversation={entry.c}
                group={entry.group}
                picked={picked.has(entry.c.id)}
                favorite={kept.isFavorite(entry.c.id)}
                tags={kept.tagsOf(entry.c.id)}
                onPick={() => toggle(entry.c.id)}
                onFavorite={() => kept.toggleFavorite(entry.c.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMenu({ at: { x: e.clientX, y: e.clientY }, c: entry.c });
                }}
              />
            );
          }}
        />
      ) : (
        <div className="ys-pad">
          <EmptyState level={2} title="No matches" description="Try another filter." />
        </div>
      )}

      <FolderNameDialog
        mode={folderDialog}
        initial={folder?.name ?? ''}
        onClose={() => setFolderDialog(undefined)}
        onSave={async (name) => {
          if (folderDialog === 'rename' && folder) await actions.renameFolder(folder.id, name);
          else {
            const f = await actions.createFolder(name, filter);
            navigate({ name: 'conversations', folder: f.id });
          }
        }}
      />
      <TagDialog
        ids={tagging}
        onClose={() => setTagging(undefined)}
        onDone={() => setPicked(new Set())}
      />
      <ContextMenu at={menu?.at ?? null} label={menu ? `Actions for ${menu.c.title}` : 'Actions'} items={menu ? rowMenu(menu.c) : []} onClose={() => setMenu(undefined)} />
      <ConfirmDialog
        open={!!confirmDelete}
        title={confirmDelete && confirmDelete.length > 1 ? `Delete ${confirmDelete.length} conversations?` : 'Delete this conversation?'}
        message="They are removed from your library and its projects. Highlights and knowledge from them are kept, marked as having no source."
        confirmLabel="Delete"
        onCancel={() => setConfirmDelete(undefined)}
        onConfirm={async () => {
          try {
            await actions.deleteConversations(confirmDelete ?? []);
            setPicked(new Set());
            setConfirmDelete(undefined);
          } catch {
            // Reported in the notice region.
          }
        }}
      />
    </div>
  );
}

function ConversationRow({
  conversation: c,
  group,
  picked,
  favorite,
  tags,
  onPick,
  onFavorite,
  onContextMenu,
}: {
  conversation: Conversation;
  group?: string;
  picked: boolean;
  favorite: boolean;
  tags: readonly string[];
  onPick: () => void;
  onFavorite: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
}) {
  const library = useLibrary();
  const view = useView();
  const highlights = (library.itemsByConversation.get(c.id) ?? []).filter((i) => i.anchor && i.review !== 'rejected').length;
  const projects = view.projectIdsFor(c.id).map((id) => view.projectsById.get(id)).filter((p) => p !== undefined);
  return (
    <div className={`ys-conv-row${picked ? ' is-picked' : ''}`} onContextMenu={onContextMenu}>
      {group ? (
        <span className="ys-conv-row__group" aria-hidden="true">
          {group}
        </span>
      ) : null}
      <div className="ys-conv-row__line">
        {/* A mouse shortcut only: the row itself is the control (X key, context menu), so this is
            not a second interactive element inside the list option. */}
        <span
          className="ys-conv-row__pick"
          aria-hidden="true"
          data-testid="row-pick"
          onClick={(e) => {
            e.stopPropagation();
            onPick();
          }}
        >
          <span className={`ys-conv-row__box${picked ? ' is-on' : ''}`} />
        </span>
        <SourceSpine provider={c.provider} />
        <div className="ys-conv-row__body">
          <span className="ys-conv-row__title">{c.title}</span>
          <span className="ys-conv-row__meta">
            <span>{providerLabel(c.provider)}{c.kind === 'clip' ? ' clip' : ''}</span>
            <span>{plural(c.messages.length, 'message')}</span>
            {highlights ? (
              <span className="ys-conv-row__hl">
                <Highlighter aria-hidden="true" className="ys-inline-icon" />
                {formatNumber(highlights)}
                <span className="ys-visually-hidden"> highlights</span>
              </span>
            ) : null}
            {tags.length ? (
              <span className="ys-conv-row__tags">
                {tags.slice(0, 3).map((t) => `#${t}`).join(' ')}
                {tags.length > 3 ? ` +${tags.length - 3}` : ''}
              </span>
            ) : null}
            {projects.length ? (
              <span className="ys-conv-row__projects">
                <ProjectDot color={projects[0]!.color} />
                {projects[0]!.name}
                {projects.length > 1 ? ` +${projects.length - 1}` : ''}
              </span>
            ) : null}
          </span>
        </div>
        <time className="ys-conv-row__date" dateTime={new Date(conversationTime(c)).toISOString()}>
          {formatDate(conversationTime(c))}
        </time>
        {/* Not a nested button: the list row is the control. Favouriting by keyboard is in the row's menu. */}
        <span
          className={`ys-conv-row__fav${favorite ? ' is-on' : ''}`}
          aria-hidden="true"
          data-testid="row-favorite"
          onClick={(e) => {
            e.stopPropagation();
            onFavorite();
          }}
        >
          <Star aria-hidden="true" />
        </span>
        {favorite ? <span className="ys-visually-hidden">Favourite</span> : null}
      </div>
    </div>
  );
}

function FolderNameDialog({ mode, initial, onClose, onSave }: { mode: 'new' | 'rename' | undefined; initial: string; onClose: () => void; onSave: (name: string) => Promise<void> }) {
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  if (!mode) return null;
  const save = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onSave(name.trim());
      onClose();
    } catch {
      // Reported in the notice region.
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={mode === 'new' ? 'Save as folder' : 'Rename folder'}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" busy={busy} disabled={!name.trim()} onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Input label="Folder name" hint="A folder holds your filters, not copies. It always shows what matches now." value={name} maxLength={120} onChange={(e) => setName(e.target.value)} autoFocus />
      </form>
    </Dialog>
  );
}
