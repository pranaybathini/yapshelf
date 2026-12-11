import { strToU8, zipSync, type Zippable } from 'fflate';
import { makeBackup } from './import/files';
import { conversationToMarkdown, markdownFileName, uniqueNames } from './markdown';
import type { Conversation } from './schema';

const FOLDERS: Record<string, string> = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
};

/**
 * Builds one .zip with a Markdown file per conversation, grouped by provider, plus a
 * threadkeep-backup.json that can be imported again to restore everything.
 */
export function exportAllZip(conversations: Conversation[], now = new Date()): Uint8Array {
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
      files[`threadkeep/${folder}/${names[i]}`] = strToU8(conversationToMarkdown(c));
    });
  }
  files['threadkeep/threadkeep-backup.json'] = strToU8(JSON.stringify(makeBackup(sorted, now)));
  return zipSync(files, { level: 6, mtime: now });
}

export function exportZipName(now = new Date()): string {
  return `threadkeep-export-${now.toISOString().slice(0, 10)}.zip`;
}
