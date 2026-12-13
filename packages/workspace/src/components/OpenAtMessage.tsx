import { Button } from '@yapshelf/ui';
import type { Conversation } from '@yapshelf/core/schema';
import { ExternalLink } from 'lucide-react';
import { useBackend } from '../context';
import { providerLabel } from '../format';

/**
 * "Open on ChatGPT" for one message: opens the original conversation on its site, scrolled
 * to that message. Shown only when the host can do it (the extension) and the conversation
 * has a link; clips have no single message on the site to scroll to.
 */
export function OpenAtMessage({ conversation: c, messageId }: { conversation: Conversation; messageId: string }) {
  const backend = useBackend();
  const url = c.url && c.kind === 'conversation' ? backend.liveMessageUrl?.(c, messageId) : undefined;
  if (!url) return null;
  return (
    <Button size="sm" variant="ghost" icon={<ExternalLink />} onClick={() => backend.openExternal(url)}>
      Open on {providerLabel(c.provider)}
    </Button>
  );
}
