import { Checkbox, EmptyState, Input, Select, SplitView, VirtualListbox } from '@yapshelf/ui';
import { PROVIDERS, type Conversation } from '@yapshelf/core/schema';
import { matchesFilter, type Filter } from '@yapshelf/core/search';
import { BookOpen, Highlighter } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ProjectDot, ProviderAvatar } from '../components/common';
import { useLibrary, useView } from '../context';
import { formatDate, formatNumber, plural, providerLabel } from '../format';
import { navigate } from '../router';
import { Reader } from './Reader';

export const ROW_HEIGHT = 64;

export function ConversationsView({ selectedId, messageId }: { selectedId?: string; messageId?: string }) {
  const library = useLibrary();
  const view = useView();
  const [provider, setProvider] = useState<Filter>('all');
  const [projectId, setProjectId] = useState('');
  const [withHighlights, setWithHighlights] = useState(false);
  const [text, setText] = useState('');

  const filtered = useMemo(() => {
    const needle = text.trim().toLowerCase();
    const inProject = projectId && projectId !== '__none' ? new Set(view.conversationIdsFor(projectId)) : undefined;
    return library.conversations.filter((c) => {
      if (!matchesFilter(c.provider, c.kind, provider)) return false;
      if (inProject && !inProject.has(c.id)) return false;
      if (projectId === '__none' && view.projectIdsFor(c.id).length) return false;
      if (withHighlights && !(library.itemsByConversation.get(c.id) ?? []).some((i) => i.anchor && i.review !== 'rejected')) return false;
      if (needle && !c.title.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [library.conversations, library.itemsByConversation, view, provider, projectId, withHighlights, text]);

  const selected = selectedId ? library.conversationsById.get(selectedId) : undefined;
  const selectedIndex = selected ? filtered.indexOf(selected) : -1;
  const projects = library.projects.filter((p) => !p.archivedAt);

  const list = (
    <div className="ys-conv-list">
      <div className="ys-conv-list__head">
        <h1 className="ys-conv-list__title">Conversations</h1>
        <p className="ys-muted" aria-live="polite">
          {filtered.length === library.conversations.length
            ? plural(library.conversations.length, 'conversation')
            : `${formatNumber(filtered.length)} of ${formatNumber(library.conversations.length)}`}
        </p>
        <div className="ys-filters">
          <Input label="Filter by title" hideLabel placeholder="Filter by title" type="search" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="ys-filters__row">
            <Select
              label="Source"
              hideLabel
              value={provider}
              onChange={(e) => setProvider(e.target.value as Filter)}
              options={[
                { value: 'all', label: 'All sources' },
                ...PROVIDERS.map((p) => ({ value: p, label: providerLabel(p) })),
                { value: 'clips', label: 'Clips' },
              ]}
            />
            <Select
              label="Project"
              hideLabel
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              options={[
                { value: '', label: 'Any project' },
                { value: '__none', label: 'No project' },
                ...projects.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
          </div>
          <Checkbox label="Has highlights" checked={withHighlights} onChange={(e) => setWithHighlights(e.target.checked)} />
        </div>
      </div>
      {filtered.length ? (
        <VirtualListbox
          label="Conversations"
          count={filtered.length}
          rowHeight={ROW_HEIGHT}
          getKey={(i) => filtered[i]!.id}
          selectedIndex={selectedIndex >= 0 ? selectedIndex : undefined}
          onActivate={(i) => navigate({ name: 'conversations', id: filtered[i]!.id })}
          renderRow={(i) => <ConversationRow conversation={filtered[i]!} />}
        />
      ) : (
        <div className="ys-pad">
          <EmptyState
            level={2}
            title={library.conversations.length ? 'No matches' : 'No conversations yet'}
            description={
              library.conversations.length
                ? 'Try another filter.'
                : 'Save a chat with the extension, or import an export in Settings.'
            }
          />
        </div>
      )}
    </div>
  );

  let detail;
  if (selected) detail = <Reader key={selected.id} conversation={selected} messageId={messageId} />;
  else if (selectedId)
    detail = (
      <div className="ys-pad">
        <EmptyState title="Not in your library" description="This conversation was deleted or has not been saved here." action={<a href="#/conversations">Back to conversations</a>} />
      </div>
    );
  else
    detail = (
      <div className="ys-pad">
        <EmptyState icon={<BookOpen />} title="Choose a conversation" description="Select one from the list to read it, highlight passages and add it to projects." />
      </div>
    );

  return <SplitView list={list} detail={detail} showDetail={!!selectedId} />;
}

function ConversationRow({ conversation: c }: { conversation: Conversation }) {
  const library = useLibrary();
  const view = useView();
  const highlights = (library.itemsByConversation.get(c.id) ?? []).filter((i) => i.anchor && i.review !== 'rejected').length;
  const projects = view.projectIdsFor(c.id).map((id) => view.projectsById.get(id)).filter((p) => p !== undefined);
  return (
    <div className="ys-conv-row">
      <ProviderAvatar provider={c.provider} />
      <div className="ys-conv-row__body">
        <span className="ys-conv-row__title">{c.title}</span>
        <span className="ys-conv-row__meta">
          {formatDate(c.updatedAt ?? c.savedAt)} · {plural(c.messages.length, 'message')}
          {c.kind === 'clip' ? ' · Clip' : null}
          {highlights ? (
            <span className="ys-conv-row__hl">
              {' · '}
              <Highlighter aria-hidden="true" className="ys-inline-icon" />
              {formatNumber(highlights)}
              <span className="ys-visually-hidden"> highlights</span>
            </span>
          ) : null}
          {projects.length ? (
            <span className="ys-conv-row__projects">
              {projects.slice(0, 3).map((p) => (
                <ProjectDot key={p.id} color={p.color} />
              ))}
              <span className="ys-visually-hidden">In {projects.map((p) => p.name).join(', ')}</span>
            </span>
          ) : null}
        </span>
      </div>
    </div>
  );
}
