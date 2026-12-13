/**
 * The library's address bar state:
 *   #/c/<conversation id>                   a conversation
 *   #/c/<conversation id>/m/<message id>    a conversation, scrolled to one message
 *   #/settings                              backup and folder sync
 */
export type Route =
  | { view: 'library'; conversationId: string | null; messageId: string | null }
  | { view: 'settings' };

export function parseRoute(hash: string): Route {
  if (hash === '#/settings') return { view: 'settings' };
  const match = /^#\/c\/([^/]+)(?:\/m\/([^/]+))?$/.exec(hash);
  if (!match) return { view: 'library', conversationId: null, messageId: null };
  try {
    return {
      view: 'library',
      conversationId: decodeURIComponent(match[1]!),
      messageId: match[2] ? decodeURIComponent(match[2]) : null,
    };
  } catch {
    return { view: 'library', conversationId: null, messageId: null };
  }
}

export function routeHash(route: Route): string {
  if (route.view === 'settings') return '#/settings';
  if (!route.conversationId) return '';
  const c = `#/c/${encodeURIComponent(route.conversationId)}`;
  return route.messageId ? `${c}/m/${encodeURIComponent(route.messageId)}` : c;
}
