import { href, type Route } from '@yapshelf/workspace/router';

/**
 * Addresses inside the library page (library.html), which hosts the shared workspace. The
 * popup and other extension pages build them here so they always match the workspace's
 * router.
 */
export function libraryHash(route: Route): string {
  return href(route);
}

export function conversationHash(conversationId: string, messageId?: string): string {
  return href({ name: 'conversations', id: conversationId, messageId });
}

export const SETTINGS_HASH = href({ name: 'settings' });

/**
 * The library's addresses before it became the workspace, still found in bookmarks and
 * open tabs:
 *   #/c/<conversation id>                   a conversation
 *   #/c/<conversation id>/m/<message id>    a conversation, scrolled to one message
 *   #/settings                              backup and folder sync (the same in the workspace)
 * Returns the workspace address for an old one, or null when `hash` is not an old address.
 */
export function translateLegacyHash(hash: string): string | null {
  const match = /^#\/c\/([^/?#]+)(?:\/m\/([^/?#]+))?\/?$/.exec(hash);
  if (!match) return null;
  try {
    const conversationId = decodeURIComponent(match[1]!);
    const messageId = match[2] ? decodeURIComponent(match[2]) : undefined;
    if (!conversationId) return null;
    return conversationHash(conversationId, messageId || undefined);
  } catch {
    // A broken old link opens the conversations list rather than an error.
    return href({ name: 'conversations' });
  }
}
