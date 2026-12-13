/// <reference lib="webworker" />
import { ImportError, importFromBytes, type ImportResult } from '@yapshelf/core/import/files';

export type ImportWorkerRequest = { buffer: ArrayBuffer; fileName: string; savedAt: number };
export type ImportWorkerResponse = { ok: true; result: ImportResult } | { ok: false; error: string };

self.onmessage = (event: MessageEvent<ImportWorkerRequest>) => {
  const { buffer, fileName, savedAt } = event.data;
  let response: ImportWorkerResponse;
  try {
    response = { ok: true, result: importFromBytes(new Uint8Array(buffer), fileName, savedAt) };
  } catch (error) {
    response = {
      ok: false,
      error: error instanceof ImportError ? error.message : 'The file could not be read. It may be too large or damaged.',
    };
  }
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(response);
};
