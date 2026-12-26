import { drawScene as draw, type DrawnBox, type Drawing } from '@yapshelf/core/draw-scene';

/** Every element id starts with this, also after someone moves things around, so a sample can be told from a drawing of your own. */
export const DEMO_ELEMENT = 'demo-';

export interface DemoDrawing extends Pick<Drawing, 'arrows'> {
  /** `chat` is the key of a chat that the shape leads to. */
  boxes: (Omit<DrawnBox, 'link'> & { chat?: string })[];
}

export const drawScene = ({ boxes, arrows }: DemoDrawing, chatLink: (key: string) => string): string =>
  draw({ boxes: boxes.map(({ chat, ...box }) => ({ ...box, ...(chat ? { link: chatLink(chat) } : {}) })), arrows }, DEMO_ELEMENT);
