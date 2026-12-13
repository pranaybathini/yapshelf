/// <reference lib="webworker" />
import { ImportError, importFromBytes, type ImportResult } from '@yapshelf/core/import/files';

export type ImportWorkerRequest = { buffer: ArrayBuffer; fileName: string; savedAt: number };
export type ImportWorkerResponse = { ok: true; result: ImportResult } | { ok: false; error: string };

// Parsing a large export can take seconds, so it runs here, off the page's main thread.
self.onmessage = (event: MessageEvent<ImportWorkerRequest>) => {
  const { buffer, fileName, savedAt } = event.data;
  let response: ImportWorkerResponse;
  try {
    response = { ok: true, result: importFromBytes(new Uint8Array(buffer), fileName, savedAt) };
  } catch (error) {
    response = { ok: false, error: error instanceof ImportError ? error.message : 'The file could not be read.' };
  }
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(response);
};
