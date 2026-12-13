import { findMessageElement } from '../adapters/locate';
import type { ProviderAdapter } from '../adapters/types';

export interface JumpOptions {
  adapter: ProviderAdapter;
  doc: Document;
  messageId: string;
  sourceId: string | null;
  /** How many times to look while the page is still loading its messages. */
  attempts?: number;
  intervalMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const FOCUS_MS = 2_000;

/**
 * Scrolls a chat page to a saved message and outlines it briefly. Best effort: if the
 * message is not on the page (not loaded, or the id is not shown by the site), nothing
 * happens. It never throws and never changes the page's URL.
 */
export async function jumpToMessage(options: JumpOptions): Promise<boolean> {
  const { adapter, doc, messageId, sourceId } = options;
  const attempts = options.attempts ?? 20;
  const intervalMs = options.intervalMs ?? 500;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  try {
    for (let i = 0; i < attempts; i++) {
      const element = findMessageElement(adapter, doc, messageId, sourceId);
      if (element) {
        focusRing(doc, element as HTMLElement);
        return true;
      }
      if (i < attempts - 1) await sleep(intervalMs);
    }
  } catch {
    // Best effort only.
  }
  return false;
}

function focusRing(doc: Document, element: HTMLElement): void {
  const reduce = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  element.scrollIntoView?.({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  const { outline, outlineOffset } = element.style;
  element.style.outline = '3px solid #2b5e50';
  element.style.outlineOffset = '4px';
  setTimeout(() => {
    element.style.outline = outline;
    element.style.outlineOffset = outlineOffset;
  }, FOCUS_MS);
}
