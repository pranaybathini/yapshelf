import { strToU8, zipSync, type Zippable } from 'fflate';
import { safeFileName, uniqueNames } from '../markdown';
import { renderCsv } from './csv';
import { renderDocx } from './docx';
import { renderHtml } from './html';
import { renderJson } from './json';
import { renderMarkdown } from './markdown';
import { renderPdf } from './pdf';
import { renderText } from './text';
import { EXPORT_FORMATS, FORMAT_INFO, type ExportEntry, type ExportFile, type ExportFormat, type ExportOptions } from './types';

export * from './types';
export { stripCodeFences } from './blocks';

/** Formats that read better as one file for the whole selection (for analysis). */
const COMBINED: readonly ExportFormat[] = ['csv', 'json'];

/** Renders one conversation (or, for CSV and JSON, a list) in one format. */
export function renderEntries(entries: readonly ExportEntry[], format: ExportFormat, options: ExportOptions, now = new Date()): Uint8Array {
  if (!entries.length) throw new Error('Nothing to export.');
  const first = entries[0]!;
  switch (format) {
    case 'md':
      return strToU8(renderMarkdown(first, options));
    case 'txt':
      return strToU8(renderText(first, options));
    case 'html':
      return strToU8(renderHtml(first, options));
    case 'json':
      return strToU8(renderJson(entries, options, now));
    case 'csv':
      return strToU8(renderCsv(entries));
    case 'pdf':
      return renderPdf(first, options, now);
    case 'docx':
      return renderDocx(first, options, now);
  }
}

export function exportFileName(entry: ExportEntry, format: ExportFormat): string {
  const date = new Date(entry.conversation.updatedAt ?? entry.conversation.createdAt ?? entry.conversation.savedAt).toISOString().slice(0, 10);
  return `${date} ${safeFileName(entry.conversation.title)}.${FORMAT_INFO[format].ext}`;
}

export interface BuildExportInput {
  entries: readonly ExportEntry[];
  formats: readonly ExportFormat[];
  options: ExportOptions;
  /** Name for the single file or the zip, without extension. */
  baseName?: string;
  now?: Date;
}

/** The files an export will contain, by path, before any zipping. */
export function plannedFiles({ entries, formats }: Pick<BuildExportInput, 'entries' | 'formats'>): { path: string; format: ExportFormat; entries: ExportEntry[] }[] {
  const chosen = EXPORT_FORMATS.filter((f) => formats.includes(f));
  const folder = chosen.length > 1;
  const out: { path: string; format: ExportFormat; entries: ExportEntry[] }[] = [];
  for (const format of chosen) {
    const dir = folder ? `${FORMAT_INFO[format].label.toLowerCase().replace(/\s+/g, '-')}/` : '';
    if (COMBINED.includes(format) && entries.length > 1) {
      out.push({ path: `${dir}conversations.${FORMAT_INFO[format].ext}`, format, entries: [...entries] });
      continue;
    }
    const names = uniqueNames(entries.map((e) => exportFileName(e, format)));
    entries.forEach((e, i) => out.push({ path: `${dir}${names[i]}`, format, entries: [e] }));
  }
  return out;
}

/**
 * Builds the download: the file itself when the export is one file, otherwise a zip with a
 * folder per format. Every file is rendered from the saved data, nothing is renamed.
 */
export function buildExport(input: BuildExportInput): ExportFile {
  const { entries, formats, options, baseName } = input;
  const now = input.now ?? new Date();
  if (!entries.length) throw new Error('Choose at least one conversation to export.');
  if (!formats.length) throw new Error('Choose at least one format.');
  const plan = plannedFiles({ entries, formats });
  const rendered = plan.map((p) => ({ ...p, data: renderEntries(p.entries, p.format, options, now) }));
  const cleanBase = baseName?.trim() ? safeFileName(baseName.trim(), 'yapshelf-export') : undefined;
  if (rendered.length === 1) {
    const only = rendered[0]!;
    const ext = FORMAT_INFO[only.format].ext;
    return { name: cleanBase ? `${cleanBase}.${ext}` : only.path, mime: FORMAT_INFO[only.format].mime, data: only.data };
  }
  const files: Zippable = {};
  const root = cleanBase ?? `yapshelf-export-${now.toISOString().slice(0, 10)}`;
  for (const r of rendered) files[`${root}/${r.path}`] = r.data;
  return { name: `${root}.zip`, mime: 'application/zip', data: zipSync(files, { level: 6, mtime: now }) };
}

export { buildVault, type VaultInput } from './vault';
