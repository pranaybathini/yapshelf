import { z } from 'zod';
import { parseLink, type LibraryLink } from './notes';

/**
 * The diagrams you draw. A diagram is kept as the text of an `.excalidraw` file, so it opens in any
 * app that reads one. The words in it can be searched, and a small picture stands for it in lists.
 */

export const SKETCH_LIMITS = { title: 120, scene: 20_000_000, thumb: 400_000 } as const;
export const UNTITLED_SKETCH = 'Untitled diagram';

interface Scene {
  elements: unknown[];
}

function readScene(scene: string): Scene | undefined {
  try {
    const raw = JSON.parse(scene) as Partial<Scene> | null;
    return raw && typeof raw === 'object' && Array.isArray(raw.elements) ? (raw as Scene) : undefined;
  } catch {
    return undefined;
  }
}

const ts = z.number().int().nonnegative();

export const sketchSchema = z.object({
  id: z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/, 'Invalid id'),
  title: z.string().trim().min(1).max(SKETCH_LIMITS.title),
  scene: z
    .string()
    .max(SKETCH_LIMITS.scene, 'This diagram is too large to keep. Take out a picture and try again.')
    .refine((scene) => readScene(scene) !== undefined, 'This is not a diagram.'),
  /** Only a picture that is in the text itself: a link would tell a server that you looked. */
  thumb: z.string().max(SKETCH_LIMITS.thumb).regex(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]*$/).optional(),
  createdAt: ts,
  updatedAt: ts,
});
export type Sketch = z.infer<typeof sketchSchema>;

export const emptyScene = (): string => JSON.stringify({ type: 'excalidraw', version: 2, source: 'yapshelf', elements: [], appState: {}, files: {} });

/** What is written in a diagram: its texts and the names of its frames, one per line. */
export function sketchText(scene: string): string {
  const lines: string[] = [];
  for (const element of readScene(scene)?.elements ?? []) {
    if (!element || typeof element !== 'object') continue;
    const { text, name, isDeleted } = element as { text?: unknown; name?: unknown; isDeleted?: unknown };
    const said = typeof text === 'string' ? text : name;
    if (isDeleted !== true && typeof said === 'string' && said.trim()) lines.push(said.replace(/\s+/g, ' ').trim());
  }
  return lines.join('\n');
}

export interface SketchArrow {
  from: string;
  to: string;
  label?: string;
}

/** Which named shapes the arrows of a diagram join. */
export function sketchArrows(scene: string): SketchArrow[] {
  interface Shape {
    id?: unknown;
    type?: unknown;
    text?: unknown;
    name?: unknown;
    containerId?: unknown;
    isDeleted?: unknown;
    startBinding?: { elementId?: unknown } | null;
    endBinding?: { elementId?: unknown } | null;
  }
  const shapes = (readScene(scene)?.elements ?? []).filter((e): e is Shape => typeof e === 'object' && e !== null && (e as Shape).isDeleted !== true);
  const names = new Map<unknown, string>();
  for (const { id, text, name, containerId } of shapes) {
    const said = typeof text === 'string' ? text : name;
    // The words in a box are an element of their own that says which box it is in.
    const shape = containerId ?? id;
    if (typeof shape === 'string' && typeof said === 'string' && said.trim()) names.set(shape, said.replace(/\s+/g, ' ').trim());
  }
  return shapes.flatMap(({ id, type, startBinding, endBinding }) => {
    const from = names.get(startBinding?.elementId ?? undefined);
    const to = names.get(endBinding?.elementId ?? undefined);
    if (type !== 'arrow' || !from || !to) return [];
    const label = names.get(id);
    return [{ from, to, ...(label && { label }) }];
  });
}

/** Everything in the library that the shapes of a diagram point at. */
export function sketchLinks(scene: string): LibraryLink[] {
  return (readScene(scene)?.elements ?? []).flatMap((element) => {
    const { link, isDeleted } = (element ?? {}) as { link?: unknown; isDeleted?: unknown };
    const to = isDeleted !== true && typeof link === 'string' ? parseLink(link) : undefined;
    return to ? [to] : [];
  });
}

/** What a person draws. Left out are the kinds that show a page of another site inside the drawing. */
const DRAWN = new Set(['rectangle', 'diamond', 'ellipse', 'arrow', 'line', 'freedraw', 'text', 'image', 'frame', 'magicframe']);
const PICTURE = /^data:image\/(?:png|jpeg|webp|gif|bmp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon)[;,]/i;
const LINK = /^(?:https?:|mailto:|yapshelf:)/i;

export interface OpenScene {
  elements: Record<string, unknown>[];
  background?: string;
  files: Record<string, { id: string; dataURL: string }>;
}

/**
 * A diagram as it may be opened. A file can come from anyone, and nothing in it may load something
 * from the internet or run: pages inside the drawing, pictures by address and odd links are left out.
 */
export function openScene(scene: string): OpenScene {
  const raw = (readScene(scene) ?? { elements: [] }) as Scene & { appState?: unknown; files?: unknown };
  const elements = raw.elements.flatMap((element) => {
    if (!element || typeof element !== 'object' || !DRAWN.has((element as { type?: string }).type ?? '')) return [];
    const { link, ...rest } = element as Record<string, unknown>;
    return [typeof link === 'string' && LINK.test(link) ? { ...rest, link } : { ...rest, link: null }];
  });
  const background = (raw.appState as { viewBackgroundColor?: unknown } | undefined)?.viewBackgroundColor;
  const files = Object.entries((raw.files && typeof raw.files === 'object' ? raw.files : {}) as Record<string, { dataURL?: unknown } | null>).flatMap(([id, file]) =>
    typeof file?.dataURL === 'string' && PICTURE.test(file.dataURL) ? [[id, { ...file, id, dataURL: file.dataURL }] as const] : [],
  );
  return {
    elements,
    ...(typeof background === 'string' && /^(?:#[\da-f]{3,8}|transparent)$/i.test(background) ? { background } : {}),
    files: Object.fromEntries(files),
  };
}
