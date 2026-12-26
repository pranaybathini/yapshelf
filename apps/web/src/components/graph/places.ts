import type { LiveNode, Point } from './from-library';

/** What is looked at, and from where. The sphere turns by `yaw` and then tips by `pitch`, both in radians. */
export interface Look {
  width: number;
  height: number;
  yaw: number;
  pitch: number;
  /** The node in the middle, with everything it is connected to around it. */
  chosen?: number;
  /** The topic that stands out on the sphere. */
  topic?: number;
}

export interface Spot {
  x: number;
  y: number;
  /** 1 is the usual size of a dot. */
  size: number;
  /** How strong it is drawn, from 0 to 1. */
  ink: number;
}

/** How much larger things in front are. */
const LENS = 0.24;
const QUIET = 0.13;

function turned([x, y, z]: Point, yaw: number, pitch: number): Point {
  const across = x * Math.cos(yaw) + z * Math.sin(yaw);
  const deep = z * Math.cos(yaw) - x * Math.sin(yaw);
  return [across, y * Math.cos(pitch) - deep * Math.sin(pitch), y * Math.sin(pitch) + deep * Math.cos(pitch)];
}

/** How to turn the sphere so that a place on it faces you. */
export function facing([x, y, z]: Point): { yaw: number; pitch: number } {
  return { yaw: Math.atan2(-x, z), pitch: Math.atan2(y, Math.hypot(x, z)) };
}

function seen(at: Point, { width, height, yaw, pitch }: Look, out = 1): Spot {
  const [x, y, z] = turned(at, yaw, pitch);
  const near = 1 / (1 - z * LENS);
  const r = (Math.min(width, height) / 2 - 26) * Math.sqrt(1 - LENS * LENS) * out;
  return { x: width / 2 + x * r * near, y: height / 2 - y * r * near, size: near, ink: 0.2 + 0.8 * ((z + 1) / 2) ** 1.4 };
}

/** The edge of the sphere on the screen. */
export const edge = ({ width, height }: Look) => ({ x: width / 2, y: height / 2, r: Math.min(width, height) / 2 - 26 });

const STEP = Math.PI / 24;
const ring = (at: (angle: number) => Point) => Array.from({ length: 49 }, (_, i) => at(i * STEP));
/** Lines around the sphere, like those of a globe. */
const RINGS: Point[][] = [
  ...[0, 1, 2, 3, 4, 5].map((i) => ring((a) => [Math.sin(a) * Math.cos((i * Math.PI) / 6), Math.cos(a), Math.sin(a) * Math.sin((i * Math.PI) / 6)])),
  ...[-0.5, 0, 0.5].map((y) => ring((a) => [Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)])),
];

/** The part of those lines that is on the side you see, as a path. */
export function globe(look: Look): string {
  return RINGS.map((points) => {
    let drawing = false;
    return points
      .map((at) => {
        const front = turned(at, look.yaw, look.pitch)[2] > LENS;
        const { x, y } = seen(at, look);
        const part = front ? `${drawing ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}` : '';
        drawing = front;
        return part;
      })
      .join('');
  }).join('');
}

/** Where a line between two dots passes when it follows the sphere instead of going through it. */
export function halfway(a: Point, b: Point, look: Look): { x: number; y: number } {
  const sum: Point = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const length = Math.hypot(...sum);
  return length < 0.2 ? seen(a, look) : seen([sum[0] / length, sum[1] / length, sum[2] / length], look);
}

export const topicSpots = (topics: readonly { at: Point }[], look: Look): Spot[] => topics.map((t) => seen(t.at, look));

/** Where every dot is: on the sphere, or around the chosen one with the rest quiet behind it. */
export function spotsFor(nodes: readonly LiveNode[], look: Look): Spot[] {
  const { chosen, topic, width, height } = look;
  if (chosen === undefined) {
    return nodes.map((n) => {
      const spot = seen(n.at, look);
      return topic === undefined || n.topic === topic ? spot : { ...spot, ink: spot.ink * 0.25 };
    });
  }
  const spots = nodes.map((n) => ({ ...seen(n.at, look), ink: QUIET }));
  const middle = { x: width / 2, y: height / 2 };
  // Everyone goes to the seat nearest to where they come from, so their ways do not cross.
  const around = nodes[chosen]!.near.map(({ to }) => ({ to, from: Math.atan2(spots[to]!.y - middle.y, spots[to]!.x - middle.x) })).sort((a, b) => a.from - b.from);
  seats(around.length, width, height).forEach((seat, i) => (spots[around[i]!.to] = { ...seat, size: 1.15, ink: 1 }));
  spots[chosen] = { ...middle, size: 1.5, ink: 1 };
  return spots;
}

/** Places around the middle, in the order of the angle, with room for a name of two lines under each. */
function seats(count: number, width: number, height: number): { x: number; y: number }[] {
  const small = isSmall(width);
  const x = Math.min(width / 2 - 66, 270);
  const [up, down] = [height / 2 - 20, height / 2 - 60];
  // Both sides get the same, one above the other. One that is left goes above the middle, or to a side where that is too tight.
  const top = small ? 0 : count % 2;
  const column = (sign: 1 | -1, side: number) =>
    Array.from({ length: side }, (_, i) => {
      const t = side === 1 ? 0 : (i / (side - 1)) * 2 - 1;
      // The one in the middle of three stands further out than the other two.
      return { x: width / 2 + sign * x * (side === 3 && t !== 0 ? 0.86 : 1), y: height / 2 + (t < 0 ? t * up * 0.78 : t * down * 0.86) };
    });
  const left = Math.floor((count - top) / 2);
  return [...column(-1, left), ...column(1, count - top - left), ...(top ? [{ x: width / 2, y: height / 2 - up * 0.92 }] : [])].sort(
    (a, b) => Math.atan2(a.y - height / 2, a.x - width / 2) - Math.atan2(b.y - height / 2, b.x - width / 2),
  );
}

/** On a phone the name of the chosen one is only beside the picture. Around it there is no room for more. */
export const isSmall = (width: number) => width < 460;

const LINE = 18;

/** A name in lines that fit next to each other: two of about the same length, or three when it is very long. */
export function inLines(name: string): string[] {
  if (name.length <= LINE) return [name];
  const breaks = [...name.matchAll(/ /g)].map((m) => m.index);
  const at = breaks.reduce((best, b) => (Math.abs(b - name.length / 2) <= Math.abs(best - name.length / 2) ? b : best), breaks[0] ?? name.length);
  const two = [name.slice(0, at), name.slice(at + 1)].filter(Boolean);
  if (two.every((part) => part.length <= LINE)) return two;
  return name.split(' ').reduce<string[]>((lines, word) => {
    const last = lines.at(-1);
    return last && last.length + word.length < LINE ? [...lines.slice(0, -1), `${last} ${word}`] : [...lines, word];
  }, []);
}
