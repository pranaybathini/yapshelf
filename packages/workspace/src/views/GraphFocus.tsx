import { useLibrary } from '../context';
import { sharedTerms, type GraphNode, type KnowledgeGraph } from '@yapshelf/core/graph';
import { useState } from 'react';

export function GraphFocus({
  node,
  graph,
  open,
  select,
  back,
  previous,
}: {
  node: GraphNode;
  graph: KnowledgeGraph;
  open: string;
  select: (id: string) => void;
  back: () => void;
  previous?: () => void;
}) {
  const { conversationsById } = useLibrary();
  const source = conversationsById.get(node.ref);
  const [page, setPage] = useState(0);
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const links = graph.edges.filter((e) => e.a === node.id || e.b === node.id).sort((a, b) => b.weight - a.weight);
  const visible = links.slice(page * 6, page * 6 + 6);
  return (
    <section
      className="ys-focus-map"
      aria-label="Connection map"
      onKeyDown={(e) => {
        if (e.key === 'Escape') back();
      }}
    >
      <header>
        <div>
          {previous && <button onClick={previous}>← Back</button>}{' '}
          <button onClick={back}>{previous ? 'Overview' : '← Overview'}</button>
        </div>
        <span>
          {links.length} {links.length === 1 ? 'connection' : 'connections'}
        </span>
      </header>
      <div className="ys-focus-plot">
        <a href={open} className="ys-focus-center">
          <small>{node.kind}</small>
          <strong>{node.label}</strong>
          <span>Open ↗</span>
        </a>
        {visible.length ? (
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {visible.map((edge, i) => {
              const left = i % 2 === 0;
              const y = ((Math.floor(i / 2) + 0.5) * 100) / Math.ceil(visible.length / 2);
              return (
                <path
                  key={i}
                  d={`M50 50 C${left ? 34 : 66} 50 ${left ? 38 : 62} ${y} ${left ? 25 : 75} ${y}`}
                  fill="none"
                  stroke={edge.kind === 'similar' ? '#8ec5f7' : '#efc778'}
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>
        ) : (
          <p>No visible connections. Try enabling more filters.</p>
        )}
        {visible.map((edge, i) => {
          const other = nodes.get(edge.a === node.id ? edge.b : edge.a)!;
          const target = conversationsById.get(other.ref);
          const terms =
            edge.kind === 'similar' && source && target ? sharedTerms(source, target, graph.clusters[node.cluster]?.terms) : [];
          return (
            <button
              key={other.id}
              className="ys-focus-peer"
              style={{
                [i % 2 ? 'right' : 'left']: '2%',
                top: ((Math.floor(i / 2) + 0.5) * 100) / Math.ceil(visible.length / 2) + '%',
              }}
              onClick={() => select(other.id)}
              title={other.label}
            >
              <small>
                {edge.kind === 'similar'
                  ? terms.length
                    ? 'Both mention ' + terms.slice(0, 2).join(' · ')
                    : 'Shared wording'
                  : edge.kind === 'tag'
                    ? 'Shared tag'
                    : 'Project link'}
              </small>
              <strong>{other.label}</strong>
            </button>
          );
        })}
      </div>
      <footer>
        {links.length > 6 ? (
          <>
            <button disabled={!page} onClick={() => setPage(page - 1)}>
              Previous
            </button>
            {page + 1} / {Math.ceil(links.length / 6)}
            <button disabled={(page + 1) * 6 >= links.length} onClick={() => setPage(page + 1)}>
              Next
            </button>
          </>
        ) : links.length ? (
          'Select a connection to explore it'
        ) : (
          ''
        )}
      </footer>
    </section>
  );
}
