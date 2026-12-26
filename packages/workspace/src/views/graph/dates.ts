import type { Conversation } from '@yapshelf/core/schema';

/** When each chat was started, or saved when the file did not say. */
export const startedAt = (chats: readonly Conversation[]): Map<string, number> => new Map(chats.map((c) => [c.id, c.createdAt ?? c.savedAt]));
