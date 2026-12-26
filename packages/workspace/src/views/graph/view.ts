import type { Place } from './forces';

/** How the map sits on the stage: its zoom, and where its origin is. */
export interface View {
  k: number;
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export const CLOSEST = 6;
export const FURTHEST = 0.05;

const boxOf = (points: readonly Place[]) => {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const p of points) {
    left = Math.min(left, p.x);
    right = Math.max(right, p.x);
    top = Math.min(top, p.y);
    bottom = Math.max(bottom, p.y);
  }
  return { width: right - left, height: bottom - top, x: (left + right) / 2, y: (top + bottom) / 2 };
};

const centred = (box: Place, k: number, stage: Size): View => ({ k, x: stage.width / 2 - box.x * k, y: stage.height / 2 - box.y * k });

/** Space to keep free at the edges of the stage. */
export interface Inset {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The view in which these points fill the stage up to the inset, but not larger than `closest`. */
export function fitInside(points: readonly Place[], stage: Size, inset: Inset, closest = 2.2): View {
  const box = boxOf(points);
  const inner = { width: stage.width - inset.left - inset.right, height: stage.height - inset.top - inset.bottom };
  const k = Math.max(FURTHEST, Math.min(inner.width / Math.max(1, box.width), inner.height / Math.max(1, box.height), closest));
  const view = centred(box, k, inner);
  return { k, x: view.x + inset.left, y: view.y + inset.top };
}

/** A stage that these points fill, as wide as `width` unless they form a high column or are only a few. */
export function stageFor(points: readonly Place[], width: number, inset: Inset, closest: number): Size {
  const box = boxOf(points);
  const [beside, above] = [inset.left + inset.right, inset.top + inset.bottom];
  const k = Math.min(closest, (width - beside) / Math.max(1, box.width), (width * 1.4 - above) / Math.max(1, box.height));
  return { width: Math.round(Math.max(640, box.width * k + beside)), height: Math.round(Math.max(420, box.height * k + above)) };
}

/** The view that shows all of these points. */
export function fitView(points: readonly Place[], stage: Size): View {
  if (!points.length) return { k: 1, x: stage.width / 2, y: stage.height / 2 };
  const box = boxOf(points);
  const room = (length: number) => length - Math.min(150, length * 0.22);
  return centred(box, Math.max(FURTHEST, Math.min(room(stage.width) / Math.max(1, box.width), room(stage.height) / Math.max(1, box.height), 2.2)), stage);
}

/**
 * The view that brings some of the points to the middle, with room beside them for names. It never goes further out
 * than the whole map, and not so close that you lose track of where on the map you are.
 */
export function viewOn(points: readonly Place[], stage: Size, whole: View): View {
  const box = boxOf(points);
  const side = Math.min(210, stage.width * 0.22);
  const edge = Math.min(90, stage.height * 0.18);
  const fit = Math.min((stage.width - side * 2) / Math.max(1, box.width), (stage.height - edge * 2) / Math.max(1, box.height));
  return centred(box, Math.max(whole.k, Math.min(fit, whole.k * 3, 4.25)), stage);
}

/** Part of the way from one view to another, at an even pace for the eye. */
export function between(from: View, to: View, t: number, stage: Size): View {
  const middle = (v: View) => ({ x: (stage.width / 2 - v.x) / v.k, y: (stage.height / 2 - v.y) / v.k });
  const [a, b] = [middle(from), middle(to)];
  return centred({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, from.k * (to.k / from.k) ** t, stage);
}

/** Zooms while the point under the pointer stays where it is. */
export function zoomAt(view: View, factor: number, at: Place): View {
  const k = Math.min(CLOSEST, Math.max(FURTHEST, view.k * factor));
  return { k, x: at.x - ((at.x - view.x) / view.k) * k, y: at.y - ((at.y - view.y) / view.k) * k };
}
