import { mergeBackup } from '@yapshelf/core/restore';
import { maxSealedBytes, openBackup, portableBackup, sealBackup } from '@yapshelf/core/sealed';
import type { Repository } from '@yapshelf/core/db';

export type PairMode = 'A' | 'B' | 'daily';
export function pairPicker() {
  const win = window as Window & { showDirectoryPicker?: (opts: { mode: 'readwrite'; id: string }) => Promise<FileSystemDirectoryHandle> };
  return win.showDirectoryPicker?.({ mode: 'readwrite', id: 'yapshelf-encrypted' });
}
export async function readSealed(file: File, password: string) {
  if (file.size > maxSealedBytes) throw new Error('This file exceeds the 128 MiB limit.');
  return openBackup(new Uint8Array(await file.arrayBuffer()), password);
}
async function existing(dir: FileSystemDirectoryHandle, name: string) {
  try {
    return await (await dir.getFileHandle(name)).getFile();
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotFoundError') return;
    throw err;
  }
}
async function put(dir: FileSystemDirectoryHandle, name: string, bytes: Uint8Array<ArrayBuffer>) {
  const out = await (await dir.getFileHandle(name, { create: true })).createWritable();
  try {
    await out.write(bytes);
    await out.close();
  } catch (err) {
    await out.abort().catch(() => {});
    throw err;
  }
}

/** Two independent writers, each with its own file. No deletion propagation. */
export function pairSession(repo: Repository, dir: FileSystemDirectoryHandle, mode: PairMode, password: string) {
  const storageKey = 'yapshelf.pairWriter';
  const writer = mode === 'daily' ? '' : localStorage.getItem(storageKey) || crypto.randomUUID();
  if (writer) localStorage.setItem(storageKey, writer);
  let received = '';
  let written = '';
  let day = '';
  let busy = false;
  let stopped = false;
  const daily = mode === 'daily';
  const peer = 'yapshelf-' + (mode === 'A' ? 'B' : 'A') + '.ysafe';
  const own = 'yapshelf-' + mode + '.ysafe';
  const run = async () => {
    if (busy || stopped) return;
    busy = true;
    try {
      const today = new Date().toISOString().slice(0, 10);
      if (daily && day === today) return;
      const current = !daily && !written ? await existing(dir, own) : undefined;
      if (current && (await readSealed(current, password)).writer !== writer) {
        throw new Error('Another computer already has this place in the folder. Pick the other choice or an empty folder.');
      }
      const peerFile = daily ? undefined : await existing(dir, peer);
      const version = peerFile ? peerFile.lastModified + '-' + peerFile.size : '';
      const parsed = peerFile && version !== received ? await readSealed(peerFile, password) : undefined;
      if (parsed && (!parsed.writer || parsed.writer === writer)) throw new Error('This computer already has both places in the folder. Use the other computer or an empty folder.');
      if (stopped) return;
      if (day !== today) {
        const safety = await sealBackup(await portableBackup(repo), password);
        if (stopped) return;
        await put(dir, 'backup-' + today + '-' + crypto.randomUUID() + '.ysafe', safety);
        day = today;
      }
      if (daily || stopped) return 'Today’s backup is saved.';
      if (parsed) {
        await mergeBackup(repo, parsed);
        received = version;
      }
      const backup = await portableBackup(repo);
      const body = new TextEncoder().encode(JSON.stringify({ ...backup, exportedAt: '' }));
      const fingerprint = new Uint8Array(await crypto.subtle.digest('SHA-256', body)).join('-');
      if (!stopped && fingerprint !== written) {
        const data = await sealBackup(backup, password, writer);
        const otherWriter = await existing(dir, own);
        if (otherWriter && (await readSealed(otherWriter, password)).writer !== writer)
          throw new Error('Another computer has taken this place in the folder. Pick an empty folder.');
        if (stopped) return;
        await put(dir, own, data);
        written = fingerprint;
      }
      return parsed ? 'Added what is new from the other computer.' : 'The copy is up to date.';
    } finally {
      busy = false;
    }
  };
  return {
    run,
    stop: () => {
      stopped = true;
    },
  };
}
