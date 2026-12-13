import { ImportError, importFromBytes, type ImportResult } from '@yapshelf/core/import/files';
import type { ImportWorkerRequest, ImportWorkerResponse } from './import.worker';

/** Parses an export file off the main thread so a large import does not freeze the page. */
export async function parseImportFile(file: File): Promise<ImportResult> {
  const buffer = await file.arrayBuffer();
  const savedAt = Date.now();
  let worker: Worker;
  try {
    worker = new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return importFromBytes(new Uint8Array(buffer), file.name, savedAt);
  }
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
    const request: ImportWorkerRequest = { buffer, fileName: file.name, savedAt };
    worker.postMessage(request, [buffer]);
  });
}
