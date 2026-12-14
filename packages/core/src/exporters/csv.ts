import { iso } from './common';
import type { ExportEntry } from './types';

const BOM = String.fromCharCode(0xfeff);
const COLUMNS = ['conversation_id', 'title', 'provider', 'message_index', 'message_id', 'role', 'model', 'timestamp', 'characters', 'content'];

/**
 * Spreadsheet programs run cells that start with = + - @ as formulas. Such a cell gets a
 * leading apostrophe so a chat message can never execute. A normal "- " list bullet is left alone.
 */
export function csvCell(value: string): string {
  let v = value;
  if (/^[=+@\t\r]/.test(v) || /^-(?!\s)/.test(v)) v = `'${v}`;
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** One row per message. UTF-8 with a byte order mark so Excel reads accents correctly. */
export function renderCsv(entries: readonly ExportEntry[]): string {
  const rows: string[] = [COLUMNS.join(',')];
  for (const { conversation: c } of entries) {
    c.messages.forEach((m, i) => {
      rows.push(
        [c.id, c.title, c.provider, String(i + 1), m.id, m.role, m.model ?? '', iso(m.createdAt) ?? '', String(m.content.length), m.content]
          .map(csvCell)
          .join(','),
      );
    });
  }
  return `${BOM}${rows.join('\r\n')}\r\n`;
}
