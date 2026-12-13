import type { Repository } from '@yapshelf/core/db';
import { ImportError, importFromBytes, type ImportKind, type ImportResult } from '@yapshelf/core/import/files';
import type { ImportWorkerRequest, ImportWorkerResponse } from './import.worker';

export type ImportStage = 'reading' | 'parsing' | 'saving' | 'merging';

export const STAGE_LABELS: Record<ImportStage, string> = {
  reading: 'Reading the file',
  parsing: 'Finding conversations',
  saving: 'Saving conversations',
  merging: 'Adding projects and knowledge',
};

export interface ImportProgress {
  stage: ImportStage;
  /** Conversations saved so far, during `saving`. */
  done?: number;
  total?: number;
}

export interface ImportOutcome {
  kind: ImportKind;
  added: number;
  updated: number;
  unchanged: number;
  skipped: number;
  projects: number;
  items: number;
}

export type Parser = (bytes: ArrayBuffer, fileName: string, savedAt: number) => Promise<ImportResult>;

/** Parses in a Web Worker when the browser can start one, otherwise on the main thread. */
export const parseInWorker: Parser = (buffer, fileName, savedAt) => {
  let worker: Worker;
  try {
    worker = new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return Promise.resolve(importFromBytes(new Uint8Array(buffer), fileName, savedAt));
  }
  return new Promise<ImportResult>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<ImportWorkerResponse>) => {
      worker.terminate();
      if (event.data.ok) resolve(event.data.result);
      else reject(new ImportError(event.data.error));
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new ImportError('The file could not be read.'));
    };
    const request: ImportWorkerRequest = { buffer, fileName, savedAt };
    worker.postMessage(request, [buffer]);
  });
};

export const parseOnMainThread: Parser = async (buffer, fileName, savedAt) => importFromBytes(new Uint8Array(buffer), fileName, savedAt);

/** Conversations are saved in batches so progress can be shown for large exports. */
const BATCH = 250;

/**
 * Imports a ChatGPT or Claude export, or a YapShelf backup, into the repository: parse,
 * save conversations, then merge a backup's projects, knowledge and memory.
 */
export async function importFile(
  repo: Repository,
  file: { name: string; arrayBuffer(): Promise<ArrayBuffer> },
  onProgress: (p: ImportProgress) => void = () => {},
  parse: Parser = parseInWorker,
): Promise<ImportOutcome> {
  onProgress({ stage: 'reading' });
  const buffer = await file.arrayBuffer();
  onProgress({ stage: 'parsing' });
  const result = await parse(buffer, file.name, Date.now());
  if (result.conversations.length === 0 && !result.extras) {
    throw new ImportError(
      result.skipped > 0 ? `None of the ${result.skipped} conversations in that file could be read.` : 'That file has no conversations in it.',
    );
  }
  const outcome: ImportOutcome = {
    kind: result.kind,
    added: 0,
    updated: 0,
    unchanged: 0,
    skipped: result.skipped,
    projects: 0,
    items: 0,
  };
  const total = result.conversations.length;
  onProgress({ stage: 'saving', done: 0, total });
  for (let i = 0; i < total; i += BATCH) {
    const summary = await repo.save(result.conversations.slice(i, i + BATCH), 'import');
    outcome.added += summary.added;
    outcome.updated += summary.updated;
    outcome.unchanged += summary.unchanged;
    onProgress({ stage: 'saving', done: Math.min(i + BATCH, total), total });
  }
  if (result.extras) {
    onProgress({ stage: 'merging' });
    const merged = await repo.mergeExtras(result.extras);
    outcome.projects = merged.projects;
    outcome.items = merged.items;
  }
  return outcome;
}

export function describeOutcome(o: ImportOutcome): string {
  const source = o.kind === 'chatgpt' ? 'ChatGPT export' : o.kind === 'claude' ? 'Claude export' : 'YapShelf backup';
  const parts = [`${o.added} new`, `${o.updated} updated`, `${o.unchanged} already here`];
  let text = `From the ${source}: ${parts.join(', ')}.`;
  if (o.kind === 'backup') text += ` ${o.projects} projects and ${o.items} knowledge items added or updated.`;
  if (o.skipped) text += ` ${o.skipped} entries could not be read and were skipped.`;
  return text;
}
