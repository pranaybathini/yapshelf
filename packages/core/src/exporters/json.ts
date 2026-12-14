import { exportableHighlights } from './common';
import type { ExportEntry, ExportOptions } from './types';

export const EXPORT_JSON_FORMAT = 'yapshelf-conversations';

/** Structured data: every message with its id, role, model and time, exactly as saved. */
export function renderJson(entries: readonly ExportEntry[], o: ExportOptions, now: Date): string {
  const conversations = entries.map((e) => {
    const c = e.conversation;
    return {
      id: c.id,
      provider: c.provider,
      sourceId: c.sourceId,
      kind: c.kind,
      title: c.title,
      url: c.url,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      savedAt: c.savedAt,
      messageCount: c.messages.length,
      messages: c.messages.map((m) => ({ id: m.id, role: m.role, content: m.content, model: m.model, createdAt: o.timestamps ? m.createdAt : undefined })),
      highlights: o.highlights
        ? exportableHighlights(e).map((i) => ({
            id: i.id,
            type: i.type,
            title: i.title,
            content: i.content,
            comment: i.comment,
            review: i.review,
            origin: i.origin,
            messageId: i.anchor?.messageId,
            quote: i.anchor?.quote,
            createdAt: i.createdAt,
          }))
        : undefined,
    };
  });
  return `${JSON.stringify({ format: EXPORT_JSON_FORMAT, version: 1, exportedAt: now.toISOString(), count: conversations.length, conversations }, null, 2)}\n`;
}
