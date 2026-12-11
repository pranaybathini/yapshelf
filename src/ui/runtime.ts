import { browser } from 'wxt/browser';
import type { PageRequest, ProbeTabResponse, SaveTabResponse } from '../core/protocol';

type ResponseFor<R extends PageRequest> = R['type'] extends 'tk:probe-tab' ? ProbeTabResponse : SaveTabResponse;

export function askWorker<R extends PageRequest>(request: R): Promise<ResponseFor<R>> {
  return browser.runtime.sendMessage(request) as Promise<ResponseFor<R>>;
}

export const LIBRARY_PATH = '/library.html';

export function openLibrary(hash = ''): void {
  void browser.tabs.create({ url: browser.runtime.getURL(LIBRARY_PATH) + hash });
}
