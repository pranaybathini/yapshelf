import type {StudioData} from './studio';
import { strToU8, zipSync, type Zippable } from 'fflate';
import { BACKUP_FILE_NAME, makeBackup } from './import/files';
import { conversationToMarkdown, markdownFileName, uniqueNames } from './markdown';
import type { Conversation } from './schema';
import { PICTURE_FOLDER } from './restore';
import { emptySnapshot, type LibrarySnapshot } from './snapshot';

const FOLDERS: Record<string, string> = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
};

/**
 * Builds one .zip with a Markdown file per conversation, grouped by provider, plus a
 * yapshelf-backup.json that can be imported again to restore everything, including
 * projects, highlights, knowledge and project memory, and the pictures, by file name.
 */
export function exportAllZip(library: LibrarySnapshot | Conversation[], now = new Date(), pictures?: ReadonlyMap<string, Uint8Array>): Uint8Array {
  return exportStudioZip(library, now, undefined, pictures);
}

export function exportStudioZip(library:LibrarySnapshot | Conversation[], now:Date, studio?:StudioData, pictures?: ReadonlyMap<string, Uint8Array>):Uint8Array {
  const snap: LibrarySnapshot = Array.isArray(library) ? { ...emptySnapshot(), conversations: library } : library;
  const conversations = snap.conversations;
  const sorted = [...conversations].sort(
    (a, b) => (b.updatedAt ?? b.savedAt) - (a.updatedAt ?? a.savedAt) || a.id.localeCompare(b.id),
  );
  const groups = new Map<string, Conversation[]>();
  for (const c of sorted) {
    const folder = c.kind === 'clip' ? 'Clips' : (FOLDERS[c.provider] ?? c.provider);
    groups.set(folder, [...(groups.get(folder) ?? []), c]);
  }
  const files: Zippable = {};
  for (const [folder, list] of groups) {
    const names = uniqueNames(list.map(markdownFileName));
    list.forEach((c, i) => {
      files[`yapshelf/${folder}/${names[i]}`] = strToU8(conversationToMarkdown(c));
    });
  }
  files[`yapshelf/${BACKUP_FILE_NAME}`] = strToU8(JSON.stringify({...makeBackup({ ...snap, conversations: sorted }, now),studio}));
  // Pictures are compressed already.
  for (const [name, bytes] of pictures ?? []) files[`yapshelf/${PICTURE_FOLDER}/${name}`] = [bytes, { level: 0 }];
  return zipSync(files, { level: 6, mtime: now });
}

export function exportZipName(now = new Date()): string {
  return `yapshelf-export-${now.toISOString().slice(0, 10)}.zip`;
}
