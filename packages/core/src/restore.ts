import type { Repository } from './db';
import { IMAGE_LIMITS, imageLinks, type StoredImage } from './images';
import type { ImportResult } from './import/files';
import { difference, receive } from './recovery';
import { withSavedText } from './same-words';
import { mergeStudio } from './studio';

/**
 * Bringing a library back from a copy kept outside the browser: a folder, a zip or an encrypted
 * file. Merges; what is already here is never replaced by something older.
 */

/** Adds a backup to the library. Newer edits win, and a chat that differs waits in Recovery. */
export async function mergeBackup(repo: Repository, backup: Pick<ImportResult, 'conversations' | 'extras' | 'studio'>) {
  const local = new Map((await repo.snapshot()).conversations.map((c) => [c.id, c]));
  const incoming = backup.conversations.filter((c) => {
    const prior = local.get(c.id);
    // Leave out a copy that is still catching up with this one.
    return !prior || !difference(withSavedText(prior, c), prior).append;
  });
  const result = await receive(repo, incoming, { importing: true });
  if (backup.extras) await repo.mergeExtras(backup.extras);
  if (backup.studio) await mergeStudio(repo.database, backup.studio);
  return result;
}

/** The folder pictures are kept in, next to the library file. */
export const PICTURE_FOLDER = 'yapshelf-pictures';

const ENDINGS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };
const TYPES = new Map(Object.entries(ENDINGS).map(([type, ending]) => [ending, type]));

/** A fingerprint of the chat and the link, so a file name gives neither away. */
export async function pictureKey(conversationId: string, url: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${conversationId}\n${url}`));
  return Array.from(new Uint8Array(digest, 0, 20), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The name of the file a picture is kept in. */
export async function pictureFile(conversationId: string, url: string, type: string): Promise<string> {
  return `${await pictureKey(conversationId, url)}.${ENDINGS[type] ?? 'bin'}`;
}

/** Every picture as a file, until they take up `most` bytes. `left` counts the ones that did not fit. */
export async function pictureFiles(repo: Repository, most = Infinity): Promise<{ files: Map<string, Uint8Array>; left: number }> {
  const files = new Map<string, Uint8Array>();
  let left = 0;
  let total = 0;
  for (const [id, url] of await repo.pictureKeys()) {
    const picture = await repo.getImage(id, url);
    if (!picture) continue;
    if (total + picture.size > most) {
      left++;
      continue;
    }
    total += picture.size;
    files.set(await pictureFile(id, url, picture.type), picture.bytes);
  }
  return { files, left };
}

/** How many pictures are read into memory before they are saved. */
const AT_ONCE = 40;

/**
 * Puts kept pictures back with the chats whose messages link to them. `names` are the files there
 * are; a file that belongs to none of these chats is never read. Returns how many came back.
 */
export async function restorePictures(
  repo: Repository,
  conversationIds: readonly string[],
  names: readonly string[],
  read: (name: string) => Promise<Uint8Array | undefined>,
): Promise<number> {
  const files = new Map(names.map((name) => [name.split('.')[0]!, name]));
  if (!files.size) return 0;
  const have = new Set((await repo.pictureKeys()).map((key) => key.join('\n')));
  let restored = 0;
  let waiting: StoredImage[] = [];
  const save = async () => {
    const chats = await repo.database.conversations.bulkGet([...new Set(waiting.map((p) => p.conversationId))]);
    // Through the same door as an import, so the chat's record of its pictures is right as well.
    await receive(repo, chats.filter((c) => !!c), { importing: true, pictures: waiting });
    restored += waiting.length;
    waiting = [];
  };
  for (const id of conversationIds) {
    const chat = await repo.get(id);
    if (!chat) continue;
    for (const url of imageLinks(chat.messages)) {
      if (have.has(`${id}\n${url}`)) continue;
      const name = files.get(await pictureKey(id, url));
      const type = name && TYPES.get(name.split('.')[1] ?? '');
      if (!name || !type) continue;
      const bytes = await read(name);
      if (!bytes?.length || bytes.length > IMAGE_LIMITS.perImage) continue;
      waiting.push({ conversationId: id, url, type, bytes, size: bytes.length, savedAt: chat.savedAt });
    }
    if (waiting.length >= AT_ONCE) await save();
  }
  if (waiting.length) await save();
  return restored;
}
