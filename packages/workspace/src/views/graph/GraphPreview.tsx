import { buildGraph } from '@yapshelf/core/graph';
import { useDeferredValue, useEffect, useMemo } from 'react';
import { useLibrary } from '../../context';
import { snapshotOf } from '../../data/store';
import { plural } from '../../format';
import { href, navigate } from '../../router';
import { useAppearance } from '../../theme';
import { startedAt } from './dates';
import { useStage } from './use-stage';
import '../graph.css';

const MOST = 80;

/** A small graph of the latest chats, for Home. */
export function GraphPreview() {
  const library = useLibrary();
  const [appearance] = useAppearance();
  const chats = useDeferredValue(library.conversations);
  const graph = useMemo(
    () => buildGraph({ ...snapshotOf(library), conversations: chats.slice(0, MOST) }),
    // The library object changes on every table change; only these parts feed the graph.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chats, library.projects, library.projectConversations, library.meta],
  );
  const [stage, attach] = useStage(true);
  useEffect(() => {
    stage.current?.setGraph(graph, startedAt(chats), false);
  }, [stage, graph, chats]);
  useEffect(() => {
    stage.current?.repaint();
  }, [stage, appearance]);
  useEffect(() => {
    stage.current?.hear({ click: (id) => id && navigate({ name: 'graph', node: id }) });
  });
  const shown = graph.nodes.filter((n) => n.kind === 'conversation').length;
  return (
    <div className="ys-map-preview">
      <div className="ys-graph__stage">
        <canvas
          ref={attach}
          className="ys-graph__canvas"
          role="img"
          aria-label={`Map of ${plural(shown, 'conversation')}. Open the graph to browse connections.`}
        />
      </div>
      <span>{chats.length > MOST ? `Latest ${MOST} chats` : plural(shown, 'chat')}</span>
      <a href={href({ name: 'graph' })}>Open the graph</a>
    </div>
  );
}
