import type { NewItem } from '../db';
import type { ExtractorInfo, KnowledgeType } from '../model';
import type { Conversation } from '../schema';

/** One piece of knowledge an extractor found in a conversation. */
export interface ExtractedItem {
  type: KnowledgeType;
  title: string;
  content: string;
  /** The message it came from, when known. */
  messageId?: string;
  /** The exact passage it came from, used to anchor the item. */
  quote?: string;
  /** 0–1: how sure the extractor is. */
  confidence: number;
}

export interface Extractor {
  info: ExtractorInfo;
  extract(conversation: Conversation, signal?: AbortSignal): Promise<ExtractedItem[]>;
}

/** What `planExtraction` proposes; nothing is written until the caller creates the items. */
export interface ExtractionPlan {
  toCreate: NewItem[];
  /** Items skipped because the library (or the same batch) already has them. */
  duplicates: number;
  failed: { conversationId: string; error: string }[];
}

/** The error an aborted extraction rejects with. */
export function abortError(signal?: AbortSignal): Error {
  const reason: unknown = signal?.reason;
  if (reason instanceof Error) return reason;
  return new DOMException('The extraction was cancelled.', 'AbortError');
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError(signal);
}
