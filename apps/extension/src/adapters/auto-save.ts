import { outermost } from './dom';
import { structuralTurns } from './structure';
import { stableHash } from '@yapshelf/core/model';
import type { PageContext, ProviderAdapter } from './types';

/** The text of a reply, or nothing when its only words are on buttons, as beside a picture ChatGPT made. */
function wordsOf(reply: Element): string {
  const text = reply.textContent?.trim() ?? '';
  const controls = Array.from(reply.querySelectorAll('button'), (button) => button.textContent).join('');
  return text.replace(/\s/g, '') === controls.replace(/\s/g, '') ? '' : text;
}

/** Require two identical observations and a completed assistant turn. */
export function autoSaveWatcher(adapter: ProviderAdapter, request: (id: string) => Promise<boolean>) {
  let previous = '';
  let saved = '';
  let pending = false;
  return async (ctx: PageContext) => {
    if (pending) return;
    const id = adapter.conversationIdFromUrl(ctx.url);
    if (!id || ctx.document.hidden || ctx.url.pathname.startsWith('/share/')) {
      previous = '';
      return;
    }
    try {
      adapter.assertReady(ctx);
    } catch {
      previous = '';
      return;
    }
    const nodes = adapter.messageElements?.(ctx.document) ?? outermost(Array.from(ctx.document.querySelectorAll(adapter.messageSelector)));
    const fallback = nodes.length ? [] : structuralTurns(ctx.document);
    const last = nodes.at(-1) ?? fallback.at(-1)?.element;
    const text = last ? wordsOf(last) : '';
    // A reply can be only a picture. It counts once the picture has loaded.
    const pictures = Array.from(last?.querySelectorAll('img') ?? []).filter((img) => img.complete && img.naturalWidth > 0).length;
    if (!last || !(text || pictures) || (fallback.at(-1)?.role ?? adapter.messageRole(last)) !== 'assistant') {
      previous = '';
      return;
    }
    const fingerprint = JSON.stringify([id, nodes.length || fallback.length, adapter.messageIdOf?.(last), stableHash(text), pictures]);
    if (fingerprint !== previous) {
      previous = fingerprint;
      return;
    }
    if (saved === fingerprint) return;
    pending = true;
    try {
      if (await request(id)) saved = fingerprint;
    } finally {
      pending = false;
    }
  };
}
