import { outermost, plainText } from './dom';
import { richMarkdown } from './html-to-markdown';

/**
 * A reader of last resort for when a site changes the markup the adapters look for. Chat sites
 * label each turn for screen readers ("You said:", "ChatGPT said:"), and that label sits inside the
 * turn it belongs to. This reads turns from those labels alone, so it needs no class or test id.
 */

const USER_LABEL = /^(you|user|human|me)\s+said\s*:?$/i;
const ASSISTANT_LABEL = /^(chatgpt|claude|assistant|gemini|copilot|perplexity|grok|deepseek|ai)\s+said\s*:?$/i;

export interface StructuralMessage {
  role: 'user' | 'assistant';
  element: Element;
  content: string;
}

const LABEL_SELECTOR = '[data-conversation-role], .sr-only, [class~="sr-only"], h1, h2, h3, h4, h5, h6';

function roleOfLabel(label: Element): 'user' | 'assistant' | null {
  const declared = label.getAttribute('data-conversation-role');
  if (declared === 'user' || declared === 'assistant') return declared;
  const text = (label.textContent ?? '').trim();
  if (USER_LABEL.test(text)) return 'user';
  if (ASSISTANT_LABEL.test(text)) return 'assistant';
  return null;
}

/** The turns on the page found by their screen-reader labels, in page order. Empty when there are none. */
export function structuralTurns(doc: Document) {
  const labels = Array.from(doc.querySelectorAll(LABEL_SELECTOR));
  const found: { role: 'user' | 'assistant'; element: Element }[] = [];
  for (const label of labels) {
    const role = roleOfLabel(label);
    const parent = label.parentElement;
    if (role && parent && parent !== doc.body) found.push({ role, element: parent });
  }
  const turns = outermost(found.map((f) => f.element));
  const roles = new Map(found.map(f => [f.element, f.role]));
  return turns.map(element => ({ element, role: roles.get(element)! }));
}

export function structuralMessages(doc: Document, base = doc.URL): StructuralMessage[] {
  const out: StructuralMessage[] = [];
  for (const { element, role } of structuralTurns(doc)) {
    // Read a copy without the labels themselves, which are not part of the message.
    const clean = (clone: Element) => {
      for (const label of clone.querySelectorAll(LABEL_SELECTOR)) if (roleOfLabel(label)) label.remove();
    };
    let content: string;
    if (role === 'user' && !element.querySelector('img,a,pre,code,strong,em,ul,ol,table')) {
      const clone = element.cloneNode(true) as Element;
      clean(clone);
      content = plainText(clone).trim();
    } else content = richMarkdown(element, base, clean);
    if (content) out.push({ role, element, content });
  }
  return out;
}

export const APPROXIMATE_WARNING =
  'The page layout has changed so this copy was read with a backup method. Check it against the page before relying on it.';
