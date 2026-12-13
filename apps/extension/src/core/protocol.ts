import { z } from 'zod';
import type { Conversation, Provider } from '@yapshelf/core/schema';

/** Messages the background worker sends to the content script. */
export type ContentRequest = { type: 'tk:probe' } | { type: 'tk:capture' } | { type: 'tk:selection' };

export type ProbeResponse = { provider: Provider; conversationId: string | null; title: string } | null;

export type CaptureResponse =
  | { ok: true; conversation: Conversation }
  | { ok: false; error: string; code?: string };

export type SelectionResponse = { ok: true; markdown: string; title: string; url: string } | { ok: false };

/** Messages extension pages (popup, library) send to the background worker. */
export const pageRequestSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('tk:probe-tab'), tabId: z.number().int().nonnegative() }),
  z.object({ type: z.literal('tk:save-tab'), tabId: z.number().int().nonnegative() }),
]);
export type PageRequest = z.infer<typeof pageRequestSchema>;

export type ProbeTabResponse =
  | { ok: true; provider: Provider; conversationId: string | null; title: string }
  | { ok: false; reason: 'unsupported' | 'reload' };

export type SaveTabResponse =
  | {
      ok: true;
      id: string;
      title: string;
      messageCount: number;
      status: 'added' | 'updated' | 'unchanged';
    }
  | { ok: false; error: string };
