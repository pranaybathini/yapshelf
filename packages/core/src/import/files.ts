import type {StudioData} from '../studio';
import {studioSchema} from './studio';
import { unzipSync, strFromU8 } from 'fflate';
import { IMAGE_LIMITS } from '../images';
import { validateConversation, type Conversation } from '../schema';
import { emptySnapshot, validateExtras, type LibraryExtras, type LibrarySnapshot } from '../snapshot';
import { looksLikeChatGptExport, parseChatGptExport } from './chatgpt';
import { looksLikeClaudeExport, parseClaudeExport } from './claude';
import { looksLikeClaudeCodeSession, parseClaudeCodeSession } from './claude-code';
import { looksLikeTranscript, parseTranscript } from './transcript';

export const BACKUP_FORMAT = 'yapshelf-backup';
/** Backups made before the rename. They hold conversations only. */
export const LEGACY_BACKUP_FORMAT = 'threadkeep-backup';
export const BACKUP_VERSION = 2;
export const BACKUP_FILE_NAME = 'yapshelf-backup.json';

export interface Backup extends LibraryExtras {
  studio?: StudioData;
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  conversations: Conversation[];
}

interface LegacyBackup {
  format: typeof LEGACY_BACKUP_FORMAT;
  version: 1;
  exportedAt: string;
  conversations: Conversation[];
}

/** A full backup: conversations plus projects, knowledge and memory. Activity is left out. */
export function makeBackup(library: LibrarySnapshot | Conversation[], now = new Date()): Backup {
  const snap: LibrarySnapshot = Array.isArray(library) ? { ...emptySnapshot(), conversations: library } : library;
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    conversations: snap.conversations,
    projects: snap.projects,
    projectConversations: snap.projectConversations,
    items: snap.items,
    memoryRevisions: snap.memoryRevisions,
    meta: snap.meta ?? [],
    folders: snap.folders ?? [],
    prompts: snap.prompts ?? [],
    sketches: snap.sketches ?? [],
  };
}

export type ImportKind = 'chatgpt' | 'claude' | 'claude-code' | 'transcript' | 'backup';

export interface ImportResult {
  studio?: StudioData;
  kind: ImportKind;
  conversations: Conversation[];
  /** Entries that were unreadable, empty or failed validation. */
  skipped: number;
  /** Projects, knowledge and memory from a YapShelf backup. */
  extras?: LibraryExtras;
  /** Pictures of these chats, by file name, from a YapShelf .zip. */
  pictures?: Map<string, Uint8Array>;
}

export class ImportError extends Error {
  override name = 'ImportError';
}

/** 1 GB: larger files are almost certainly not a chat export and would exhaust memory. */
export const MAX_IMPORT_BYTES = 1024 * 1024 * 1024;

/** Reads an export file (.zip or .json) and returns validated conversations. */
export function importFromBytes(bytes: Uint8Array, fileName: string, savedAt = Date.now()): ImportResult {
  if (bytes.byteLength > MAX_IMPORT_BYTES) throw new ImportError('That file is larger than 1 GB.');
  if (isZip(bytes)) return importFromZip(bytes, savedAt);
  const text = strFromU8(bytes);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    // Not one JSON document: a Claude Code session (one JSON event per line) or a Markdown or text transcript.
    if (looksLikeClaudeCodeSession(text)) {
      const parsed = parseClaudeCodeSession(text, savedAt);
      if (!parsed.conversations.length) throw new ImportError('No messages were found in that Claude Code session.');
      return keepValid('claude-code', parsed.conversations, parsed.skipped);
    }
    if (looksLikeTranscript(text)) {
      const parsed = parseTranscript(text, fileName, savedAt);
      if (!parsed.conversations.length) throw new ImportError('No messages were found in that file.');
      return keepValid('transcript', parsed.conversations, parsed.skipped);
    }
    throw new ImportError(
      `${fileName} was not recognised. Choose a .zip or conversations.json from ChatGPT or Claude, a Claude Code session (.jsonl) or a chat saved as Markdown or text with lines such as "You:" and "Assistant:".`,
    );
  }
  return importFromJson(data, savedAt);
}

function isZip(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

const CONVERSATIONS_FILE = /(^|\/)conversations(-\d+)?\.json$/i;
const BACKUP_FILE = /(^|\/)(threadkeep|yapshelf)-backup\.json$/i;
const PICTURE_FILE = /^yapshelf\/yapshelf-pictures\/([0-9a-f]{40}\.[a-z]{3,4})$/;

function importFromZip(bytes: Uint8Array, savedAt: number): ImportResult {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (f) =>
        ((CONVERSATIONS_FILE.test(f.name) || BACKUP_FILE.test(f.name)) && !f.name.startsWith('__MACOSX')) ||
        (PICTURE_FILE.test(f.name) && f.originalSize <= IMAGE_LIMITS.perImage),
    });
  } catch {
    throw new ImportError('The .zip file could not be opened. It may be damaged or incomplete.');
  }
  const names = Object.keys(files).filter((name) => !PICTURE_FILE.test(name)).sort();
  if (names.length === 0) {
    throw new ImportError(
      'No conversations.json was found in that .zip. Choose the export file sent by ChatGPT or Claude.',
    );
  }
  const results = names.map((name) => {
    try {
      return importFromJson(JSON.parse(strFromU8(files[name]!)), savedAt);
    } catch (error) {
      if (error instanceof ImportError) throw error;
      throw new ImportError(`${name} in the .zip is not valid JSON.`);
    }
  });
  const withExtras = results.filter((r) => r.extras);
  const pictures = new Map(Object.keys(files).flatMap((name) => (PICTURE_FILE.test(name) ? [[PICTURE_FILE.exec(name)![1]!, files[name]!] as const] : [])));
  return {
    kind: results[0]!.kind,
    studio: results.find(r=>r.studio)?.studio,
    conversations: results.flatMap((r) => r.conversations),
    skipped: results.reduce((sum, r) => sum + r.skipped, 0),
    ...(pictures.size && { pictures }),
    extras: withExtras.length
      ? {
          projects: withExtras.flatMap((r) => r.extras!.projects),
          projectConversations: withExtras.flatMap((r) => r.extras!.projectConversations),
          items: withExtras.flatMap((r) => r.extras!.items),
          memoryRevisions: withExtras.flatMap((r) => r.extras!.memoryRevisions),
          meta: withExtras.flatMap((r) => r.extras!.meta ?? []),
          folders: withExtras.flatMap((r) => r.extras!.folders ?? []),
          prompts: withExtras.flatMap((r) => r.extras!.prompts ?? []),
          sketches: withExtras.flatMap((r) => r.extras!.sketches ?? []),
        }
      : undefined,
  };
}

export function importFromJson(data: unknown, savedAt = Date.now()): ImportResult {
  if (isBackup(data)) return importBackup(data);
  if (Array.isArray(data) && data.length === 0) {
    throw new ImportError('That export has no conversations in it.');
  }
  let parsed: { conversations: Conversation[]; skipped: number };
  let kind: ImportKind;
  if (looksLikeChatGptExport(data)) {
    parsed = parseChatGptExport(data, savedAt);
    kind = 'chatgpt';
  } else if (looksLikeClaudeExport(data)) {
    parsed = parseClaudeExport(data, savedAt);
    kind = 'claude';
  } else {
    throw new ImportError(
      'This file is not a ChatGPT or Claude export or a YapShelf backup. Choose conversations.json or the .zip it came in.',
    );
  }
  return keepValid(kind, parsed.conversations, parsed.skipped);
}

function isBackup(data: unknown): data is Backup | LegacyBackup {
  if (!data || typeof data !== 'object') return false;
  const format = (data as Record<string, unknown>).format;
  return format === BACKUP_FORMAT || format === LEGACY_BACKUP_FORMAT;
}

function importBackup(data: Backup | LegacyBackup): ImportResult {
  const supported =
    (data.format === LEGACY_BACKUP_FORMAT && data.version === 1) || (data.format === BACKUP_FORMAT && data.version === BACKUP_VERSION);
  if (!supported || !Array.isArray(data.conversations)) {
    throw new ImportError('This YapShelf backup is from a newer version. Update the extension and try again.');
  }
  const base = keepValid(
    'backup',
    data.conversations.map((c) => ({ ...c, capturedVia: c?.capturedVia ?? 'backup' })),
    0,
  );
  if (data.format === LEGACY_BACKUP_FORMAT) return base;
  const { extras, skipped } = validateExtras(data);
  const studio = studioSchema.optional().safeParse(data.studio);
  if (!studio.success) throw new ImportError('The branches, versions or collections in this backup are invalid.');
  return { ...base, studio:studio.data, skipped: base.skipped + skipped, extras: { ...extras, activity: undefined } };
}

function keepValid(kind: ImportKind, candidates: unknown[], skipped: number): ImportResult {
  const conversations: Conversation[] = [];
  let invalid = 0;
  for (const c of candidates) {
    try {
      conversations.push(validateConversation(c));
    } catch {
      invalid++;
    }
  }
  return { kind, conversations, skipped: skipped + invalid };
}
