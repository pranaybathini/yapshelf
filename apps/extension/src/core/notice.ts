import { plural } from '../ui/format';
import type { SaveTabResponse } from './protocol';

/** A short note for the page a chat was saved from. */
export interface Notice {
  /** `busy` stays until the next note replaces it. */
  tone: 'busy' | 'ok' | 'warn' | 'error';
  text: string;
}

/** What a save started from the page (the shortcut) says there, in one or two sentences. */
export function saveNotice(result: SaveTabResponse): Notice {
  if (!result.ok) return { tone: 'error', text: result.error };
  if (result.review) {
    return { tone: 'warn', text: 'This chat has changes to review. Open YapShelf → Recovery. Your saved copy has not changed.' };
  }
  const count = plural(result.messageCount, 'message');
  const saved =
    result.status === 'added'
      ? `Saved to YapShelf: ${count}.`
      : result.status === 'updated'
        ? `Updated in YapShelf: ${count}.`
        : 'Already saved in YapShelf. No changes found.';
  const missing = result.requestImageRetry
    ? result.imageNote?.replace('Only the reference was kept.', 'Open the chat in YapShelf and choose Load pictures.')
    : result.imageNote;
  const rest = [result.complete ? undefined : (result.warnings[0] ?? 'Some messages may be missing.'), missing].filter(Boolean);
  return { tone: rest.length ? 'warn' : 'ok', text: [saved, ...rest].join(' ') };
}
