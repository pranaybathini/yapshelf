/**
 * Links that open a saved message on its provider's live site. The content script reads
 * `#yapshelf-msg=<id>` and scrolls to that message (see entrypoints/content.ts). Pure string
 * functions with no DOM access, so the library page can use them without pulling in the
 * chat-site adapters.
 */

/** Reads `#yapshelf-msg=<id>` from a URL hash. */
export function messageIdFromHash(hash: string): string | null {
  const match = /(?:^#|&)yapshelf-msg=([^&]{1,600})/.exec(hash);
  if (!match) return null;
  try {
    const id = decodeURIComponent(match[1]!);
    return id.length > 0 && id.length <= 200 ? id : null;
  } catch {
    return null;
  }
}

/** Link to a message on the live site. Only https provider links are ever built. */
export function liveMessageUrl(conversationUrl: string, messageId: string): string {
  const url = new URL(conversationUrl);
  url.hash = `yapshelf-msg=${encodeURIComponent(messageId)}`;
  return url.toString();
}
