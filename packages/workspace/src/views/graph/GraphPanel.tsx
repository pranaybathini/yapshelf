import { clusterTitle, sharedTerms, type GraphCluster, type GraphNode, type KnowledgeGraph } from '@yapshelf/core/graph';
import { Button, Input } from '@yapshelf/ui';
import { X } from 'lucide-react';
import { useId, useState, type RefObject } from 'react';
import { useActions, useLibrary } from '../../context';
import type { Conversation } from '@yapshelf/core/schema';
import { excerptOf, formatDate, formatNumber, plural, providerLabel } from '../../format';
import { href } from '../../router';
import { connectionsOf, reasonFor } from './connections';
import type { Listing } from './lanes';
import { HUES } from './look';
import { routeOf } from './route';

const many = (n: number) => plural(n, 'chat');
const dateOf = (c: Conversation) => formatDate(c.updatedAt ?? c.createdAt ?? c.savedAt);
/** How many names a list shows before you ask for the rest. */
const FEW = 30;

/** Everything about one dot: what it is, why it is linked to others, and the links and group you gave it. */
export function SelectedPanel({
  graph,
  node,
  heading,
  onSelect,
  onPoint,
  onLink,
  onGroup,
}: {
  graph: KnowledgeGraph;
  node: GraphNode;
  heading: RefObject<HTMLHeadingElement | null>;
  onSelect: (id: string) => void;
  onPoint: (id: string | undefined) => void;
  onLink: () => void;
  onGroup: () => void;
}) {
  const library = useLibrary();
  const actions = useActions();
  const source = library.conversationsById.get(node.ref);
  const group = library.meta.get(node.ref)?.group;
  const connections = connectionsOf(graph, node.id);
  const excerpt = source && excerptOf(source);
  const titles = new Map<string, number>();
  for (const { node: other } of connections) titles.set(other.label, (titles.get(other.label) ?? 0) + 1);
  return (
    <section className="ys-graph__selected" aria-label="Selected">
      <h2 className="ys-graph__name" tabIndex={-1} ref={heading}>
        {node.label}
      </h2>
      <p className="ys-muted ys-small">
        {source ? `${providerLabel(source.provider)}, ${dateOf(source)}` : node.kind === 'project' ? 'Project' : 'Tag'}
      </p>
      {excerpt && <p className="ys-graph__excerpt">{excerpt}</p>}
      <div className="ys-button-row">
        <a className="ys-button ys-button--primary ys-button--sm" href={href(routeOf(node))}>
          Open
        </a>
        {source && (
          <>
            <Button size="sm" onClick={onLink}>
              Link to a chat
            </Button>
            {!group && (
              <Button size="sm" onClick={onGroup}>
                Add to a group
              </Button>
            )}
          </>
        )}
      </div>
      {source && group && (
        <p className="ys-graph__in-group">
          In your group <strong>{group}</strong>
          <Button size="sm" variant="ghost" onClick={() => void actions.groupChats([source.id], undefined).catch(() => undefined)}>
            Take out
          </Button>
        </p>
      )}
      <h3 className="ys-section__title">{plural(connections.length, 'connection')}</h3>
      {connections.length ? (
        <ul className="ys-node-links" aria-label="Connected nodes">
          {connections.map(({ node: other, edge }) => {
            const chat = library.conversationsById.get(other.ref);
            const terms = edge.kind === 'similar' && source && chat ? sharedTerms(source, chat, graph.clusters[node.cluster]?.terms) : [];
            return (
              <li key={other.id}>
                <a
                  href={href({ name: 'graph', node: other.id })}
                  onPointerEnter={() => onPoint(other.id)}
                  onPointerLeave={() => onPoint(undefined)}
                  onClick={(e) => {
                    // A new tab still works. Here the map moves on without starting over.
                    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                    e.preventDefault();
                    onSelect(other.id);
                  }}
                >
                  {other.label}
                  <small>
                    {reasonFor(edge, terms)}
                    {chat && titles.get(other.label)! > 1 && `, ${dateOf(chat)}`}
                  </small>
                </a>
                {edge.kind === 'link' && (
                  <button
                    type="button"
                    aria-label={`Remove the link to ${other.label}`}
                    title="Remove this link"
                    onClick={() => void actions.unlinkChats(node.ref, other.ref).catch(() => undefined)}
                  >
                    <X size={15} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="ys-muted ys-small">Nothing is linked to this yet.</p>
      )}
    </section>
  );
}

/** Chooses the other end of a link: the chats that look alike come first, and any other by its name. */
export function LinkPanel({
  graph,
  node,
  find,
  onFind,
  onChoose,
  onCancel,
}: {
  graph: KnowledgeGraph;
  node: GraphNode;
  /** What is typed also lights up on the map. */
  find: string;
  onFind: (find: string) => void;
  onChoose: (id: string) => void;
  onCancel: () => void;
}) {
  const library = useLibrary();
  const needle = find.trim().toLowerCase();
  const connections = connectionsOf(graph, node.id);
  const linked = new Set(connections.filter((c) => c.edge.kind === 'link').map((c) => c.node.id));
  const alike = connections.map((c) => c.node);
  const chats = [...new Set([...alike, ...graph.nodes])].filter((n) => n.kind === 'conversation' && n.id !== node.id && !linked.has(n.id));
  const found = needle ? chats.filter((n) => n.label.toLowerCase().includes(needle)) : chats;
  return (
    <section className="ys-graph__link" aria-label="Link to a chat">
      <h2 className="ys-graph__name">Link “{node.label}” to…</h2>
      <Input
        label="Find a chat"
        type="search"
        autoFocus
        value={find}
        onChange={(e) => onFind(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && needle && found[0]) onChoose(found[0].id);
        }}
      />
      {found.length ? (
        <ul className="ys-topics" aria-label="Chats to link to">
          {found.slice(0, FEW).map((n) => {
            const chat = library.conversationsById.get(n.ref);
            return (
              <li key={n.id}>
                <button type="button" onClick={() => onChoose(n.id)}>
                  <span className="ys-topics__label">
                    {n.label}
                    {chat && <small>{`${providerLabel(chat.provider)}, ${dateOf(chat)}`}</small>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p role="status" className="ys-muted ys-small">
          {needle ? 'No chat with that name on the map.' : 'There is no other chat to link to yet.'}
        </p>
      )}
      {found.length > FEW && <p className="ys-muted ys-small">and {formatNumber(found.length - FEW)} more. Type a part of the name.</p>}
      <Button size="sm" variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </section>
  );
}

/** The chats you picked, to link them or put them in a group. */
export function PickedPanel({ picked, groups, onDrop, onDone }: { picked: GraphNode[]; groups: string[]; onDrop: (id: string) => void; onDone: () => void }) {
  const actions = useActions();
  const [name, setName] = useState('');
  const list = useId();
  const [first, second] = picked;
  // What went wrong is in the notice; the choice stays so you can try again.
  const finish = (work: Promise<unknown>) => void work.then(onDone).catch(() => undefined);
  return (
    <section aria-label="Picked">
      <h2 className="ys-section__title">{picked.length ? `${many(picked.length)} picked` : 'Pick some chats'}</h2>
      <p className="ys-muted ys-small">Click chats on the map to add or remove them. Hold Shift and drag to pick an area.</p>
      <ul className="ys-picked">
        {picked.slice(0, 12).map((n) => (
          <li key={n.id}>
            <span>{n.label}</span>
            <button type="button" aria-label={`Leave out ${n.label}`} onClick={() => onDrop(n.id)}>
              <X size={14} />
            </button>
          </li>
        ))}
      </ul>
      {picked.length > 12 && <p className="ys-muted ys-small">and {formatNumber(picked.length - 12)} more</p>}
      <form
        className="ys-graph-inline"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim() && picked.length) finish(actions.groupChats(picked.map((n) => n.ref), name));
        }}
      >
        <Input label="Group name" list={list} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <datalist id={list}>
          {groups.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
        <Button type="submit" variant="primary" size="sm" disabled={!name.trim() || !picked.length}>
          Group
        </Button>
      </form>
      <div className="ys-button-row">
        {first && second && picked.length === 2 && (
          <Button size="sm" onClick={() => finish(actions.linkChats(first.ref, second.ref))}>
            Link these two
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </section>
  );
}

/** One topic, app or group of your own, with its chats. */
export function ClusterPanel({
  graph,
  cluster,
  kind,
  onSelect,
  onRenamed,
}: {
  graph: KnowledgeGraph;
  cluster: GraphCluster;
  kind: string;
  onSelect: (id: string) => void;
  onRenamed: (name: string | undefined) => void;
}) {
  const actions = useActions();
  const [name, setName] = useState(cluster.label);
  const members = graph.nodes.filter((n) => n.cluster === cluster.index);
  return (
    <section aria-label={`In this ${kind}`}>
      <h2 className="ys-graph__name">{kind === 'provider' ? cluster.label : clusterTitle(cluster)}</h2>
      <p className="ys-muted ys-small">{many(cluster.conversations)}</p>
      {!cluster.own && kind === 'topic' && (
        <Button size="sm" onClick={() => void actions.groupChats(members.filter((n) => n.kind === 'conversation').map((n) => n.ref), clusterTitle(cluster)).then(() => onRenamed(clusterTitle(cluster))).catch(() => undefined)}>
          Keep as my group
        </Button>
      )}
      {cluster.own && (
        <>
          <form
            className="ys-graph-inline"
            onSubmit={(e) => {
              e.preventDefault();
              void actions.renameGroup(cluster.label, name).then(() => onRenamed(name.trim().replace(/\s+/g, ' '))).catch(() => undefined);
            }}
          >
            <Input label="Name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            <Button type="submit" size="sm" disabled={!name.trim() || name.trim() === cluster.label}>
              Rename
            </Button>
          </form>
          <Button size="sm" variant="ghost" onClick={() => void actions.groupChats(members.map((n) => n.ref), undefined).then(() => onRenamed(undefined)).catch(() => undefined)}>
            Remove this group
          </Button>
        </>
      )}
      <ul className="ys-topics">
        {members.map((n) => (
          <li key={n.id}>
            <button type="button" onClick={() => onSelect(n.id)}>
              <span className="ys-topics__label">{n.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The chats behind a number of the heatmap, or behind something worth a look. */
export function ListingPanel({ listing, nodes, onSelect }: { listing: Listing; nodes: ReadonlyMap<string, GraphNode>; onSelect: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const members = listing.ids.map((id) => nodes.get(id)).filter((n) => n !== undefined);
  return (
    <section aria-label="In this list">
      <h2 className="ys-graph__name">{listing.title}</h2>
      <p className="ys-muted ys-small">{listing.detail ?? many(members.length)}</p>
      <ul className="ys-topics">
        {(all ? members : members.slice(0, FEW)).map((n) => (
          <li key={n.id}>
            <button type="button" onClick={() => onSelect(n.id)}>
              <span className="ys-topics__label">{n.label}</span>
            </button>
          </li>
        ))}
      </ul>
      {!all && members.length > FEW && (
        <Button size="sm" variant="ghost" onClick={() => setAll(true)}>
          Show all {formatNumber(members.length)}
        </Button>
      )}
    </section>
  );
}

const hueOf = (hue: number | undefined) => (hue === undefined ? undefined : `var(--ys-chart-${HUES[hue]})`);

export function ClusterList({
  id,
  title,
  clusters,
  hues,
  empty,
  onOpen,
}: {
  id: string;
  title: string;
  clusters: GraphCluster[];
  /** The colour of a cluster on the map, for the ones that have one. */
  hues: ReadonlyMap<number, number>;
  empty?: string;
  onOpen: (cluster: GraphCluster) => void;
}) {
  const [all, setAll] = useState(false);
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="ys-section__title">
        {title}
      </h2>
      {clusters.length ? (
        <ol className="ys-topics">
          {(all ? clusters : clusters.slice(0, FEW)).map((c) => (
            <li key={c.index}>
              <button type="button" onClick={() => onOpen(c)}>
                <span className="ys-topics__dot" style={{ background: hueOf(hues.get(c.index)) }} aria-hidden="true" />
                <span className="ys-topics__label">{clusterTitle(c)}</span>
                <span className="ys-topics__n">{formatNumber(c.conversations)}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="ys-muted ys-small">{empty}</p>
      )}
      {!all && clusters.length > FEW && (
        <Button size="sm" variant="ghost" onClick={() => setAll(true)}>
          Show all {formatNumber(clusters.length)}
        </Button>
      )}
    </section>
  );
}
