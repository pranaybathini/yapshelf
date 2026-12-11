import { browser } from 'wxt/browser';
import type { PageRequest, ProbeTabResponse, SaveTabResponse } from '../core/protocol';

type ResponseFor<R extends PageRequest> = R['type'] extends 'tk:probe-tab' ? ProbeTabResponse : SaveTabResponse;

export async function askWorker<R extends PageRequest>(request: R): Promise<ResponseFor<R>> {
  const response = (await browser.runtime.sendMessage(request)) as ResponseFor<R> | undefined;
  // An empty answer means the worker did not handle the request; callers treat it as a failure.
  if (!response || typeof response !== 'object') throw new Error('No answer from the extension.');
  return response;
}

export const LIBRARY_PATH = '/library.html';

export function openLibrary(hash = ''): void {
  void browser.tabs.create({ url: browser.runtime.getURL(LIBRARY_PATH) + hash });
}
