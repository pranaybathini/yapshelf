import { ImportError, importFromBytes, type ImportResult } from '@yapshelf/core/import/files';
import type { ImportWorkerRequest, ImportWorkerResponse } from './import.worker';

/**
 * Parses an export file off the main thread so a large import does not freeze the page.
 * Falls back to the main thread when a worker cannot start. The caller's bytes are copied,
 * since the worker takes ownership of what it is sent.
 */
export async function parseImportBytes(bytes: Uint8Array, fileName: string): Promise<ImportResult> {
  const savedAt = Date.now();
  let worker: Worker;
  try {
    worker = new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return importFromBytes(bytes, fileName, savedAt);
  }
  const buffer = bytes.slice().buffer;
  return new Promise<ImportResult>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<ImportWorkerResponse>) => {
      worker.terminate();
      if (event.data.ok) resolve(event.data.result);
      else reject(new ImportError(event.data.error));
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new ImportError('The file could not be read. It may be too large or damaged.'));
    };
    const request: ImportWorkerRequest = { buffer, fileName, savedAt };
    worker.postMessage(request, [buffer]);
  });
}
