import { resolveAnchor } from '../anchors';
import type { NewItem } from '../db';
import { LIMITS_V2, deriveTitle, itemContentHash, quoteHash, type KnowledgeItem } from '../model';
import type { Conversation } from '../schema';
import { abortError, throwIfAborted, type ExtractedItem, type ExtractionPlan, type Extractor } from './types';

export interface PlanOptions {
  /** Puts every proposed item in this project. */
  projectId?: string;
  signal?: AbortSignal;
  /** Conversations extracted at once. Default 2. */
  concurrency?: number;
}

/**
 * Runs an extractor over conversations and turns what it finds into `NewItem` inputs for
 * `Repository.createItem`: origin `extractor`, review `suggested`, the extractor's info and
 * confidence, and an anchor (message id plus passage) whenever the source can be found.
 *
 * - At most `concurrency` conversations run at once.
 * - One conversation failing never stops the others; it is reported in `failed`.
 * - Items already in the library (same type, normalized content and conversation, by
 *   `itemContentHash`, whatever their review state, so rejected suggestions do not come
 *   back) and repeats within the batch are counted in `duplicates` and left out.
 * - Aborting the signal stops starting new conversations and rejects with the abort reason.
 *
 * The result keeps the input order of conversations, then each extractor's order.
 */
export async function planExtraction(
  conversations: Conversation[],
  existing: KnowledgeItem[],
  extractor: Extractor,
  opts: PlanOptions = {},
): Promise<ExtractionPlan> {
  const { signal } = opts;
  throwIfAborted(signal);
  const concurrency = Math.max(1, Math.floor(opts.concurrency ?? 2));
  const results: ({ ok: true; items: ExtractedItem[] } | { ok: false; error: string } | undefined)[] = new Array(conversations.length);

  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < conversations.length) {
      if (signal?.aborted) return;
      const index = next++;
      const conversation = conversations[index]!;
      try {
        const items = await extractor.extract(conversation, signal);
        results[index] = { ok: true, items };
      } catch (e) {
        if (signal?.aborted) return;
        results[index] = { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, conversations.length) }, worker));
  if (signal?.aborted) throw abortError(signal);

  const known = new Set(existing.map((i) => i.contentHash));
  const plan: ExtractionPlan = { toCreate: [], duplicates: 0, failed: [] };
  conversations.forEach((conversation, index) => {
    const r = results[index];
    if (!r) return;
    if (!r.ok) {
      plan.failed.push({ conversationId: conversation.id, error: r.error });
      return;
    }
    for (const found of r.items) {
      const input = toNewItem(found, conversation, extractor, opts.projectId);
      if (!input) continue;
      const hash = itemContentHash(input.type, input.content, input.conversationId);
      if (known.has(hash)) {
        plan.duplicates++;
        continue;
      }
      known.add(hash);
      plan.toCreate.push(input);
    }
  });
  return plan;
}

function toNewItem(found: ExtractedItem, conversation: Conversation, extractor: Extractor, projectId?: string): NewItem | undefined {
  const content = found.content.trim().slice(0, LIMITS_V2.itemContentLength);
  if (!content) return undefined;
  const { messageId, passage } = locate(found, conversation);
  const confidence = Number.isFinite(found.confidence) ? Math.min(1, Math.max(0, found.confidence)) : undefined;
  return {
    type: found.type,
    title: (found.title.trim() || deriveTitle(content)).slice(0, LIMITS_V2.itemTitleLength),
    content,
    conversationId: conversation.id,
    ...(projectId ? { projectId } : {}),
    ...(messageId ? { messageId } : {}),
    ...(passage ? { passage } : {}),
    origin: 'extractor',
    extractor: extractor.info,
    ...(confidence !== undefined ? { confidence } : {}),
    review: 'suggested',
  };
}

/**
 * Finds the message and passage to anchor to. The quote must really be in the message
 * (exactly, or after normalization); a message id with no usable quote anchors the whole
 * message. Nothing is anchored to a message that is not in the conversation.
 */
function locate(found: ExtractedItem, conversation: Conversation): { messageId?: string; passage?: string } {
  const quote = found.quote?.trim().slice(0, LIMITS_V2.quoteLength);
  if (quote) {
    const { message, match } = resolveAnchor(
      { scope: 'passage', messageId: found.messageId, quote, quoteHash: quoteHash(quote), sourceStatus: 'ok' },
      conversation,
    );
    if (message) {
      // Only an exact substring can be kept as the passage; otherwise anchor the whole message.
      const exact = match !== 'normalized' && message.content.includes(quote);
      return { messageId: message.id, ...(exact && quote !== message.content.trim() ? { passage: quote } : {}) };
    }
  }
  if (found.messageId && conversation.messages.some((m) => m.id === found.messageId)) return { messageId: found.messageId };
  return {};
}
