import { LIMITS_V2 } from '@yapshelf/core/model';

/** The parts of the DOM Selection API this module reads (so tests can pass a plain object). */
export interface SelectionLike {
  isCollapsed: boolean;
  anchorNode: Node | null;
  focusNode: Node | null;
  rangeCount?: number;
  toString(): string;
}

export type PassageResult =
  | { ok: true; messageId: string; passage: string }
  | { ok: false; reason: 'empty' | 'outside' | 'multiple-messages' | 'too-long'; message: string };

function messageOf(node: Node | null, root: HTMLElement): HTMLElement | null {
  const el = node instanceof HTMLElement ? node : (node?.parentElement ?? null);
  const msg = el?.closest<HTMLElement>('[data-message-id]') ?? null;
  return msg && root.contains(msg) ? msg : null;
}

/**
 * Turns the reader's text selection into what `repo.highlight` needs: the message id from
 * the nearest `[data-message-id]` element and the selected text as the passage. A selection
 * must start and end inside one message of `root`.
 */
export function passageFromSelection(selection: SelectionLike | null, root: HTMLElement): PassageResult {
  if (!selection || selection.isCollapsed || !selection.anchorNode) {
    return { ok: false, reason: 'empty', message: 'Select some text first.' };
  }
  const text = selection.toString().replace(/\u00a0/g, ' ').trim();
  if (!text) return { ok: false, reason: 'empty', message: 'Select some text first.' };
  const start = messageOf(selection.anchorNode, root);
  const end = messageOf(selection.focusNode, root);
  if (!start || !end) return { ok: false, reason: 'outside', message: 'Select text inside the conversation.' };
  if (start !== end) return { ok: false, reason: 'multiple-messages', message: 'Select text inside one message.' };
  if (text.length > LIMITS_V2.quoteLength) {
    return { ok: false, reason: 'too-long', message: 'That selection is too long to highlight. Select a shorter passage.' };
  }
  return { ok: true, messageId: start.dataset.messageId!, passage: text };
}
