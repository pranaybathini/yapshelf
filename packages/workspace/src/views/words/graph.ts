import type { LibraryWord, WordLink } from '@yapshelf/core/words';
import { textWidth } from '../export/paint';
import { createForces } from '../graph/forces';
import { WEIGHT, type CloudWord } from './Cloud';

/** Between a dot and its name, and around both. */
const GAP = 3;
const ROOM = 10;

export interface Tie extends WordLink {
  from: { x: number; y: number };
  to: { x: number; y: number };
}

export interface WordGraph {
  words: (CloudWord & { dot: number })[];
  ties: Tie[];
  height: number;
}

/** Each word as a dot with its name, near the words it goes with. Larger is more chats. */
export function layOutGraph(words: readonly LibraryWord[], links: readonly WordLink[], width: number, tall: number, font: string): WordGraph {
  if (!words.length) return { words: [], ties: [], height: 0 };
  const most = words.reduce((n, w) => Math.max(n, w.chats), 1);
  const boxes = words.map((w) => {
    const share = Math.sqrt(w.chats / most);
    const dot = Math.round(5 + 11 * share);
    const size = Math.round((width < 500 ? 12 : 12.5) + 3 * share);
    return { dot, size, width: Math.min(width, Math.max(dot * 2, Math.ceil(textWidth(w.word, size, WEIGHT, font))) + ROOM), height: dot * 2 + GAP + Math.ceil(size * 1.3) + 4 };
  });
  const at = new Map(words.map((w, i) => [w.word, i]));
  const forces = createForces(
    words.map((w) => ({ id: w.word, cluster: -1, pull: 0 })),
    links.map((l) => ({ a: at.get(l.a)!, b: at.get(l.b)!, weight: l.strength })),
    { settings: { repel: 160, distance: 60, centre: 0.05 } },
  );
  for (let i = 0; i < 320 && forces.step(); i++);

  // From the map of the forces to the room on the page, then apart until no name covers another.
  const room = boxes.reduce((sum, b) => sum + b.width * b.height, 0);
  for (let height = Math.max(tall, Math.ceil((room * 1.6) / width)); ; height = Math.ceil(height * 1.15)) {
    const x = fitted(forces.x, boxes.map((b) => b.width), width);
    const y = fitted(forces.y, boxes.map((b) => b.height), height);
    if (!apart(x, y, boxes, width, height)) continue;
    const middle = (i: number) => ({ x: x[i]! + boxes[i]!.width / 2, y: y[i]! + boxes[i]!.dot + 2 });
    return {
      words: words.map((w, i) => ({ ...w, ...boxes[i]!, x: x[i]!, y: y[i]! })),
      ties: links.map((l) => ({ ...l, from: middle(at.get(l.a)!), to: middle(at.get(l.b)!) })),
      height,
    };
  }
}

/** The left or top edge of every box, with the furthest ones against the sides. */
function fitted(places: Float64Array, sizes: readonly number[], room: number): number[] {
  const [low, high] = [places.reduce((a, b) => Math.min(a, b)), places.reduce((a, b) => Math.max(a, b))];
  return sizes.map((size, i) => (room - size) * (high > low ? (places[i]! - low) / (high - low) : 0.5));
}

/** Pushes boxes off each other. False when there is no room for that. */
function apart(x: number[], y: number[], boxes: readonly { width: number; height: number }[], width: number, height: number): boolean {
  for (let round = 0; round < 260; round++) {
    let covered = false;
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i]!;
      for (let j = i + 1; j < boxes.length; j++) {
        const b = boxes[j]!;
        const [dx, dy] = [x[j]! + b.width / 2 - x[i]! - a.width / 2, y[j]! + b.height / 2 - y[i]! - a.height / 2];
        const [overX, overY] = [(a.width + b.width) / 2 - Math.abs(dx), (a.height + b.height) / 2 - Math.abs(dy)];
        if (overX <= 0 || overY <= 0) continue;
        covered = true;
        // Up and down is the shorter way for names, which are wide.
        if (overX < overY) move(x, i, j, ((dx < 0 ? -1 : 1) * (overX + 0.5)) / 2);
        else move(y, i, j, ((dy < 0 ? -1 : 1) * (overY + 0.5)) / 2);
      }
    }
    boxes.forEach((b, i) => {
      x[i] = Math.max(0, Math.min(width - b.width, x[i]!));
      y[i] = Math.max(0, Math.min(height - b.height, y[i]!));
    });
    if (!covered) return true;
  }
  return false;
}

function move(places: number[], i: number, j: number, by: number) {
  places[i]! -= by;
  places[j]! += by;
}
