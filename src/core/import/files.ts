import { unzipSync, strFromU8 } from 'fflate';
import { validateConversation, type Conversation } from '../schema';
import { looksLikeChatGptExport, parseChatGptExport } from './chatgpt';
import { looksLikeClaudeExport, parseClaudeExport } from './claude';

export const BACKUP_FORMAT = 'threadkeep-backup';

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: 1;
  exportedAt: string;
  conversations: Conversation[];
}

export function makeBackup(conversations: Conversation[], now = new Date()): Backup {
  return { format: BACKUP_FORMAT, version: 1, exportedAt: now.toISOString(), conversations };
}

export type ImportKind = 'chatgpt' | 'claude' | 'backup';

export interface ImportResult {
  kind: ImportKind;
  conversations: Conversation[];
  /** Entries that were unreadable, empty or failed validation. */
  skipped: number;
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
  let data: unknown;
  try {
    data = JSON.parse(strFromU8(bytes));
  } catch {
    throw new ImportError(
      `${fileName} is not a .zip or JSON file. Choose the .zip from ChatGPT or Claude, or its conversations.json.`,
    );
  }
  return importFromJson(data, savedAt);
}

function isZip(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

const CONVERSATIONS_FILE = /(^|\/)conversations(-\d+)?\.json$/i;
const BACKUP_FILE = /(^|\/)threadkeep-backup\.json$/i;

function importFromZip(bytes: Uint8Array, savedAt: number): ImportResult {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (f) => (CONVERSATIONS_FILE.test(f.name) || BACKUP_FILE.test(f.name)) && !f.name.startsWith('__MACOSX'),
    });
  } catch {
    throw new ImportError('The .zip file could not be opened. It may be damaged or incomplete.');
  }
  const names = Object.keys(files).sort();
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
  return {
    kind: results[0]!.kind,
    conversations: results.flatMap((r) => r.conversations),
    skipped: results.reduce((sum, r) => sum + r.skipped, 0),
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
      'This file is not a ChatGPT or Claude export, or a Threadkeep backup. Choose conversations.json or the .zip it came in.',
    );
  }
  return keepValid(kind, parsed.conversations, parsed.skipped);
}

function isBackup(data: unknown): data is Backup {
  return !!data && typeof data === 'object' && (data as Record<string, unknown>).format === BACKUP_FORMAT;
}

function importBackup(data: Backup): ImportResult {
  if (data.version !== 1 || !Array.isArray(data.conversations)) {
    throw new ImportError('This Threadkeep backup is from a newer version. Update the extension and try again.');
  }
  return keepValid(
    'backup',
    data.conversations.map((c) => ({ ...c, capturedVia: c?.capturedVia ?? 'backup' })),
    0,
  );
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
