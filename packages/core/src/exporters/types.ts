import type { KnowledgeItem } from '../model';
import type { Conversation } from '../schema';

export const EXPORT_FORMATS = ['md', 'json', 'html', 'txt', 'csv', 'pdf', 'docx'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const FORMAT_INFO: Record<ExportFormat, { label: string; ext: string; mime: string; summary: string }> = {
  md: { label: 'Markdown', ext: 'md', mime: 'text/markdown;charset=utf-8', summary: 'Plain text with headings and code fences. Opens in Obsidian, Notion and any editor.' },
  json: { label: 'JSON', ext: 'json', mime: 'application/json', summary: 'Every message, id and timestamp as structured data, for scripts and APIs.' },
  html: { label: 'HTML', ext: 'html', mime: 'text/html;charset=utf-8', summary: 'One self-contained page that reads well offline. No scripts, no network.' },
  txt: { label: 'Plain text', ext: 'txt', mime: 'text/plain;charset=utf-8', summary: 'Unformatted text that opens anywhere.' },
  csv: { label: 'CSV', ext: 'csv', mime: 'text/csv;charset=utf-8', summary: 'One row per message, for spreadsheets and analysis.' },
  pdf: { label: 'PDF', ext: 'pdf', mime: 'application/pdf', summary: 'A paginated document with a cover page and page numbers.' },
  docx: { label: 'Word', ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', summary: 'An editable Word document with real headings and styles.' },
};

export interface ExportOptions {
  /** Provider, dates, link and counts (front matter, cover page, header block). */
  metadata: boolean;
  /** Time of each message. */
  timestamps: boolean;
  /** A closing section with the highlights and knowledge saved from the conversation. */
  highlights: boolean;
  /** Fenced code blocks. When off, readable formats show a one-line placeholder instead. */
  codeBlocks: boolean;
  /** A list of messages at the top (Markdown and HTML). */
  toc: boolean;
}

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = { metadata: true, timestamps: true, highlights: true, codeBlocks: true, toc: false };

/** One conversation and the highlights saved from it. */
export interface ExportEntry {
  conversation: Conversation;
  highlights: readonly KnowledgeItem[];
}

export interface ExportFile {
  name: string;
  mime: string;
  data: Uint8Array;
}
