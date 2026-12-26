import { manualConversation, providerForUrl, type ManualSite } from '@yapshelf/core/hosts';
import { cleanTitle, conversationId, PROVIDER_LABELS } from '@yapshelf/core/schema';
import { stableHash } from '@yapshelf/core/model';
import { outermost, stripTitleSuffix } from './dom';
import { pictureKey } from './media';
import { pictureMarkdown, richMarkdown, turnMarkdown } from './html-to-markdown';
import { CaptureError, type ProviderAdapter } from './types';

const EXCLUDED =
  'button:not(:has(img)), [role="button"]:not(:has(img)), .thinking-container, .ds-think-content, [data-testid="reasoning"], ' +
  '[aria-hidden="true"], [hidden], .cdk-visually-hidden, .sr-only, [data-no-copy="true"], script, style';

/** Removes controls and hidden text from an inert copy of a message. */
function prune(copy: Element) {
  // Gemini marks the visible lines of a question aria-hidden and repeats them in a hidden label.
  copy.querySelectorAll('.query-text-line[aria-hidden]').forEach((line) => line.removeAttribute('aria-hidden'));
  // Copilot marks the pictures it made aria-hidden, because the button around them has the name.
  copy.querySelectorAll('[id^="designer-host"] img[aria-hidden]').forEach((img) => img.removeAttribute('aria-hidden'));
  copy.querySelectorAll(EXCLUDED).forEach((child) => child.remove());
}

function cleanTextBody(body: Element) {
  const copy = body.cloneNode(true) as Element;
  prune(copy);
  return copy;
}

interface TurnSelectors {
  user: string;
  reply: string;
  questionBody?: string;
  replyBody?: string;
  /** Every block of a reply that is split by step labels and tools. Only these are read. */
  replyParts?: string;
  stop?: string;
  /** What a reply has once it is complete, on layouts that add it only then. */
  finished?: { reply: string; has: string };
  suffix?: string;
}

const rules: Record<ManualSite, TurnSelectors> = {
  gemini: {
    user: 'user-query',
    reply: 'model-response',
    questionBody: '.query-text',
    replyBody: 'message-content, .markdown',
    stop: 'model-response[aria-busy="true"], .stop-icon',
    suffix: 'Google Gemini',
  },
  grok: {
    user: '[data-testid="user-message"], .message-bubble[aria-label="You" i]',
    reply: '[data-testid="assistant-message"], .message-bubble[aria-label="Grok" i]',
    stop: '[data-testid="stop-button"]',
  },
  deepseek: {
    user: '.ds-message:has(.ds-collapsible-text):not(:has(.ds-markdown)), .ds-message-user, [data-role="user"]',
    questionBody: '.ds-collapsible-text',
    reply: '.ds-message:has(.ds-markdown), .ds-message-assistant, [data-role="assistant"]',
    stop: '.ds-stop-button',
  },
  perplexity: {
    user: '[data-message-bubble="right"], h1[class~="group/query"], [data-testid="user-message"], [data-testid="query"]',
    questionBody: '.select-text',
    replyParts: '.prose',
    reply: '[data-workflow-final-text], [data-testid="answer"], [data-testid="assistant-message"], main .prose.text-pretty, main .prose[class*="prose-invert"]',
    stop: '[data-testid="stop-answer"]',
    suffix: 'Perplexity AI',
  },
  copilot: {
    // The last one of each is the layout of copilot.com for people who are signed in.
    user: '[data-content="user"], [data-content="user-message"], [data-testid="user-message"], [data-testid="chatQuestion"]',
    questionBody: '.fai-UserMessage__message',
    reply: '[data-content="assistant"], [data-content="ai-message"], [data-testid="response-message"], [data-testid="copilot-message-div"]',
    replyBody: '.fai-CopilotMessage__content',
    finished: { reply: '[data-testid="copilot-message-div"]', has: '[data-testid="CopyButtonTestId"]' },
    stop: '[data-testid="stop-response"]',
    suffix: 'Microsoft Copilot',
  },
};

export function manualAdapter(provider: ManualSite): ProviderAdapter {
  const config = rules[provider];
  const name = PROVIDER_LABELS[provider];
  const messageSelector = [config.user, config.reply].join(', ');
  const stop = [
    'button[aria-label^="Stop response" i]',
    'button[aria-label^="Stop generating" i]',
    'button[aria-label="Stop" i]',
    '[data-testid="stop-generating"]',
    '[data-is-streaming="true"]',
    config.stop,
  ]
    .filter(Boolean)
    .join(', ');
  const title = (doc: Document) => stripTitleSuffix(doc.title, [name, config.suffix ?? name]);
  const elements = (doc: Document) =>
    outermost(
      Array.from(doc.querySelectorAll(messageSelector)).filter(
        (n) => !n.closest('aside, nav, [hidden], [aria-hidden="true"], [contenteditable="true"]'),
      ),
    );
  const roleOf = (el: Element) => (el.matches(config.user) ? ('user' as const) : ('assistant' as const));
  function read(doc: Document, base: string) {
    const seen = new Map<string, number>();
    return elements(doc).map((node) => {
      const role = roleOf(node);
      const selector = role === 'user' ? config.questionBody : config.replyBody;
      const body = (selector && node.querySelector(selector)) || node;
      const parts = role === 'assistant' && config.replyParts ? outermost(Array.from(node.querySelectorAll(config.replyParts))) : [];
      const text = (parts.length ? parts : [body])
        // Assign image keys from live elements before filtering the inert copy.
        .map((part) => (part.querySelector('img') ? richMarkdown(part, base, prune) : turnMarkdown(cleanTextBody(part), base, role === 'user')))
        .filter(Boolean)
        .join('\n\n');
      // Upload previews and generated pictures can be siblings of the text bubble.
      const attachments: string[] = [];
      if (body !== node) {
        for (const img of node.querySelectorAll('img')) {
          if (body.contains(img) || img.closest(EXCLUDED + ', [role="presentation"], .avatar, [data-testid="avatar"]')) continue;
          const src = pictureKey(img, base);
          if (src && !text.includes('](' + src + ')')) attachments.push(pictureMarkdown(img, src));
        }
      }
      const content = [text, ...new Set(attachments)].filter(Boolean).join('\n\n');
      const key = role + '-' + stableHash(content);
      const occurrence = (seen.get(key) ?? 0) + 1;
      seen.set(key, occurrence);
      return { node, message: { id: key + '-' + occurrence, role, content } };
    });
  }
  return {
    provider,
    messageSelector,
    messageRole: roleOf,
    messageElements: elements,
    findLoadedMessage: (doc, id) => read(doc, doc.URL).find((t) => t.message.id === id)?.node ?? null,
    matches: (url) => providerForUrl(url) === provider,
    conversationIdFromUrl: (url) => {
      const ref = manualConversation(url);
      return ref?.provider === provider ? ref.sourceId : null;
    },
    title: (ctx) => title(ctx.document),
    assertReady({ document }) {
      const { finished } = config;
      const last = finished && Array.from(document.querySelectorAll(finished.reply)).at(-1);
      const unfinished = last && !last.querySelector(finished.has);
      if (unfinished || document.querySelector(stop)) throw new CaptureError('Wait for ' + name + ' to finish replying.', 'still-writing');
    },
    strategies: [
      {
        name: 'page-dom',
        async run({ document, url, now }) {
          const ref = manualConversation(url);
          if (!ref || ref.provider !== provider) return null;
          const messages = read(document, url.href).map((turn) => turn.message);
          if (!messages.length) return null;
          if (messages.some((m) => !m.content.trim()))
            throw new CaptureError('A ' + name + ' message is empty. Wait and try again.', 'empty-message');
          if (messages.at(-1)?.role === 'user') throw new CaptureError('Wait for the ' + name + ' reply.', 'still-writing');
          if (!messages.some((m) => m.role === 'user')) throw new CaptureError('Load the question and reply before saving.', 'no-messages');
          const { sourceId } = ref;
          return {
            conversation: {
              id: conversationId(provider, sourceId),
              sourceId,
              provider,
              kind: 'conversation',
              title: cleanTitle(title(document) || messages[0]!.content),
              url: url.origin + url.pathname,
              savedAt: now(),
              schemaVersion: 1,
              capturedVia: 'page-dom',
              messages,
            },
            warnings: ['Experimental ' + name + ' capture saves only messages loaded on the page.'],
          };
        },
      },
    ],
  };
}
