import { browser } from 'wxt/browser';
import type { PageRequest, ResponseMap } from '../core/protocol';

/** Sends a request to the background worker and returns its typed answer. */
export async function askWorker<R extends PageRequest>(request: R): Promise<ResponseMap[R['type']]> {
  const response = (await browser.runtime.sendMessage(request)) as ResponseMap[R['type']] | undefined;
  // An empty answer means the worker did not handle the request; callers treat it as a failure.
  if (!response || typeof response !== 'object') throw new Error('No answer from the extension.');
  return response;
}

/** Like askWorker, but a failed round trip becomes an `{ ok: false }` answer. */
export async function tryWorker<R extends PageRequest>(request: R): Promise<ResponseMap[R['type']] | { ok: false; error: string }> {
  try {
    return await askWorker(request);
  } catch {
    return { ok: false, error: 'YapShelf did not answer. Close this window and try again.' };
  }
}

export const LIBRARY_PATH = '/library.html';

export function openLibrary(hash = ''): void {
  void browser.tabs.create({ url: browser.runtime.getURL(LIBRARY_PATH) + hash });
}
