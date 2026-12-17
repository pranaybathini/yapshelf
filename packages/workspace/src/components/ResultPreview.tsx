import { Button, Markdown } from '@yapshelf/ui';
import { Copy, Highlighter } from 'lucide-react';
import { useState } from 'react';
import { useActions, useLibrary } from '../context';
import type { LibraryHit } from '../data/search-adapter';
import { providerLabel, typeLabel } from '../format';
import { href } from '../router';
import { BriefButton } from './PassageBrief';
import { HighlightComposer, type HighlightDraft } from './HighlightComposer';
import { OpenAtMessage } from './OpenAtMessage';

export function ResultPreview({ hit }: { hit: LibraryHit }) {
  const library = useLibrary();
  const actions = useActions();
  const [draft, setDraft] = useState<HighlightDraft>();
  const item = hit.kind === 'item' ? library.items.find((i) => i.id === hit.itemId) : undefined;
  const c = library.conversationsById.get(hit.conversationId ?? item?.conversationId ?? hit.id);
  const message = hit.kind === 'conversation' ? c?.messages[0] : c?.messages.find((m) => m.id === (hit.messageId ?? item?.anchor?.messageId));
  const body = item?.content ?? message?.content ?? hit.snippet ?? '';
  const passage = c && message ? { conversationId: c.id, messageId: message.id } : undefined;
  return <div className="ys-preview-body">
    <small>{item ? typeLabel(item.type) : c ? providerLabel(c.provider) : 'Library'}{message ? ` · ${message.role}` : ''}</small>
    <h2>{hit.title}</h2>
    <div className="ys-preview-text"><Markdown source={body} /></div>
    <div className="ys-preview-actions">
      {body && <Button size="sm" variant="secondary" icon={<Copy />} onClick={() => void actions.copyText(body, 'Passage copied').catch(() => undefined)}>Copy</Button>}
      {passage && !item && <><BriefButton passage={passage} /><Button size="sm" variant="ghost" icon={<Highlighter />} onClick={() => setDraft({ ...passage, preview: body })}>Highlight</Button></>}
      {c && message && <OpenAtMessage conversation={c} messageId={message.id} />}
    </div>
    <div className="ys-preview-links">
      <a href={item ? href({ name: 'knowledge', id: item.id }) : href({ name: 'conversations', id: c?.id, messageId: message?.id })}>{item ? 'Open knowledge item' : 'Read conversation'}</a>
      {c && <a href={href({ name: 'graph', node: `c:${c.id}` })}>Explore connections</a>}
    </div>
    <HighlightComposer draft={draft} onClose={() => setDraft(undefined)} />
  </div>;
}
