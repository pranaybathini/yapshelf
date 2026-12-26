import { importFromJson, makeBackup, type Backup } from './import/files';
import type { Repository } from './db';
import { emptySnapshot } from './snapshot';
import { readStudio } from './studio';

const encode = new TextEncoder();
const magic = encode.encode('YAPSHELF1');
export const maxSealedBytes = 128 * 1024 * 1024;

async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (password.trim().length < 12) throw new Error('Use a passphrase of at least 12 characters.');
  const key = await crypto.subtle.importKey('raw', encode.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    key,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function portableBackup(repo: Repository, projectId?: string) {
  const snap = await repo.snapshot();
  if (!projectId) return { ...makeBackup(snap), studio: await readStudio(repo.database) };
  const project = snap.projects.find((p) => p.id === projectId);
  if (!project) throw new Error('Project no longer exists.');
  // Sharing is deliberately narrow. Linked transcripts, revision history, private
  // annotations and knowledge outside this project must stay with the sender.
  return makeBackup({ ...emptySnapshot(), projects: [{ ...project, parentId: undefined, id: crypto.randomUUID() }] });
}

export async function sealBackup(backup: Backup, password: string, writer?: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = encode.encode(JSON.stringify({ ...backup, writer }));
  const offset = magic.length + 28;
  if (body.length + offset + 16 > maxSealedBytes) throw new Error('Encrypted copies are limited to 128 MiB.');
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: magic }, await derive(password, salt), body);
  const file = new Uint8Array(offset + cipher.byteLength);
  file.set(magic);
  file.set(salt, magic.length);
  file.set(iv, magic.length + 16);
  file.set(new Uint8Array(cipher), offset);
  return file;
}

export async function openBackup(file: Uint8Array, password: string) {
  const start = magic.length;
  if (file.length > maxSealedBytes || file.length < start + 44 || !magic.every((b, i) => file[i] === b))
    throw new Error('Invalid encrypted backup.');
  const key = await derive(password, file.slice(start, start + 16));
  const data = await crypto.subtle
    .decrypt({ name: 'AES-GCM', additionalData: magic, iv: file.slice(start + 16, start + 28) }, key, file.slice(start + 28))
    .catch(() => {
      throw new Error('Wrong passphrase or damaged backup.');
    });
  const raw: unknown = JSON.parse(new TextDecoder().decode(data));
  const writer = raw && typeof raw === 'object' && 'writer' in raw && typeof raw.writer === 'string' ? raw.writer : undefined;
  const parsed = importFromJson(raw);
  if (parsed.kind !== 'backup' || !parsed.extras || parsed.skipped) throw new Error('Incomplete or invalid backup.');
  return { ...parsed, writer };
}
