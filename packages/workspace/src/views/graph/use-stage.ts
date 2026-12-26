import { useCallback, useRef } from 'react';
import { GraphStage } from './stage';

/** A graph on a canvas. Give the second value to the canvas as its `ref`. */
export function useStage(still = false) {
  const stage = useRef<GraphStage>(undefined);
  const attach = useCallback(
    (el: HTMLCanvasElement | null) => {
      if (!el) return;
      const made = new GraphStage(el, still);
      stage.current = made;
      return () => {
        made.destroy();
        stage.current = undefined;
      };
    },
    [still],
  );
  return [stage, attach] as const;
}
