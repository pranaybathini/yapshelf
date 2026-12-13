import { deriveTitle, normalizeText, type ExtractorInfo, type KnowledgeType } from '../model';
import type { Conversation, Message } from '../schema';
import { throwIfAborted, type ExtractedItem, type Extractor } from './types';

/**
 * The offline extractor: plain rules over the text, no model, no network. It finds what
 * people write explicitly ("Decision:", "TODO:", "Next steps:", "We decided to…"), the
 * questions the user asked, fixes the assistant gave as code, and links. Same input, same
 * output.
 *
 * Confidence reflects how explicit the wording is:
 *
 * | Signal                                                   | Type      | Confidence |
 * | -------------------------------------------------------- | --------- | ---------- |
 * | "Decision:" / "Decided:" / "Final decision:" line        | decision  | 0.85       |
 * | "TODO:", "Action item:", "Next step:", "- [ ] …"         | task      | 0.8        |
 * | "Open question:" / "Question:" line                      | question  | 0.8        |
 * | "Idea:" line                                             | idea      | 0.75       |
 * | "Learned:", "Lesson:", "TIL:", "Takeaway:" line          | learning  | 0.75       |
 * | list items under a bare label ("Next steps:")            | as label  | label −0.1 |
 * | "we decided…", "let's go with…" sentence                 | decision  | 0.7        |
 * | code after "fix"/"solution"/"workaround" wording         | solution  | 0.6        |
 * | link (Markdown or bare https)                            | reference | 0.6        |
 * | question sentence written by the user                    | question  | 0.4        |
 */

export const RULES_EXTRACTOR_INFO: ExtractorInfo = { kind: 'rules', name: 'yapshelf-rules', version: '1' };

const MAX_ITEMS = 50;
const MAX_USER_QUESTIONS = 3;
const MAX_LINKS = 10;
const MAX_CONTENT = 4_000;

const LABELS: { re: RegExp; type: KnowledgeType; confidence: number }[] = [
  { re: /^(?:final decision|decision|decided)$/i, type: 'decision', confidence: 0.85 },
  { re: /^(?:todo|to-do|to do|action items?|next steps?)$/i, type: 'task', confidence: 0.8 },
  { re: /^(?:open questions?|questions?)$/i, type: 'question', confidence: 0.8 },
  { re: /^ideas?$/i, type: 'idea', confidence: 0.75 },
  { re: /^(?:learned|learnt|lessons?(?: learned)?|til|(?:key )?takeaways?|note to self)$/i, type: 'learning', confidence: 0.75 },
];

/** `- **Label:** rest`, `Label: rest`, `1. Label — rest` … */
const LABEL_LINE = /^(?:\*\*|__)?([A-Za-z][A-Za-z -]{1,30}?)(?:\*\*|__)?\s*[:：]\s*(?:\*\*|__)?\s*(.*)$/;
const LIST_MARK = /^\s*(?:[-*+]|\d+[.)])\s+/;
const CHECKBOX = /^\s*[-*+]\s+\[ \]\s+(.+)$/;
const DECISION_SENTENCE =
  /\b(?:we|i)\s+(?:have\s+|'ve\s+)?decided\b|\b(?:we|i)(?:'ll| will| are going to| am going to)\s+go with\b|\blet'?s go with\b|\bwe(?:'re| are) going with\b|\bfinal decision\b/i;
const SOLUTION_LEAD = /\b(?:fix|fixed|fixes|solution|solves|solved|resolves?|resolved|workaround|corrected|the problem was|this works|should work now)\b/i;
const REQUEST_START = /^(?:can|could|would|will) you\b|^(?:please|thanks|thank you)\b/i;
const MD_LINK = /\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+)\)/g;
const BARE_URL = /(?<![(\w])https?:\/\/[^\s<>()[\]"'`]+/g;

interface Segment {
  kind: 'prose' | 'code';
  /** Exact text from the message: one line for prose, the whole fenced block for code. */
  text: string;
  /** Prose lines just before a code block. */
  lead?: string;
}

function segments(content: string): Segment[] {
  const out: Segment[] = [];
  const lines = content.split('\n');
  let fenceStart = -1;
  let fenceMark = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const m = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fenceStart === -1 && m) {
      fenceStart = i;
      fenceMark = m[1]!;
      continue;
    }
    if (fenceStart !== -1) {
      if (m && m[1]![0] === fenceMark[0] && m[1]!.length >= fenceMark.length && line.trim() === m[1]) {
        const lead = out
          .slice(-3)
          .filter((s) => s.kind === 'prose')
          .map((s) => s.text)
          .join(' ')
          .trim();
        out.push({ kind: 'code', text: lines.slice(fenceStart, i + 1).join('\n'), lead });
        fenceStart = -1;
      }
      continue;
    }
    if (line.trim()) out.push({ kind: 'prose', text: line });
    else out.push({ kind: 'prose', text: '' });
  }
  return out;
}

const sentencesOf = (line: string): string[] =>
  line
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

const clip = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/** Runs the rules over one conversation. Exposed for tests; use `rulesExtractor` in apps. */
export function extractByRules(conversation: Conversation): ExtractedItem[] {
  const out: ExtractedItem[] = [];
  const seen = new Set<string>();
  const seenUrls = new Set<string>();
  let userQuestions = 0;
  let links = 0;

  const add = (type: KnowledgeType, content: string, message: Message, quote: string, confidence: number, title?: string): void => {
    const text = content.trim();
    if (text.length < 3 || out.length >= MAX_ITEMS) return;
    const key = `${type}\u0000${normalizeText(text)}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      type,
      title: clip(title?.trim() || deriveTitle(text), 200),
      content: clip(text, MAX_CONTENT),
      messageId: message.id,
      quote: quote.trim(),
      confidence,
    });
  };

  let previousUser: Message | undefined;
  for (const message of conversation.messages) {
    if (message.role !== 'user' && message.role !== 'assistant' && message.role !== 'excerpt') continue;
    let listLabel: { type: KnowledgeType; confidence: number } | undefined;

    for (const seg of segments(message.content)) {
      if (seg.kind === 'code') {
        listLabel = undefined;
        if (message.role === 'assistant' && seg.lead && SOLUTION_LEAD.test(seg.lead)) {
          const lead = seg.lead.replace(LIST_MARK, '').trim();
          const title = lead.replace(/[:.]+$/, '').length >= 25 || !previousUser ? deriveTitle(lead) : `Fix: ${deriveTitle(previousUser.content, 80)}`;
          add('solution', `${lead}\n\n${seg.text}`, message, seg.text, 0.6, title);
        }
        continue;
      }
      const raw = seg.text;
      if (!raw.trim()) {
        listLabel = undefined;
        continue;
      }

      const box = CHECKBOX.exec(raw);
      if (box) {
        add('task', box[1]!, message, raw, 0.8);
        continue;
      }

      const isListItem = LIST_MARK.test(raw);
      const body = raw.replace(LIST_MARK, '').trim();
      const labelled = LABEL_LINE.exec(body);
      const label = labelled ? LABELS.find((l) => l.re.test(labelled[1]!.trim())) : undefined;
      if (label && labelled) {
        const rest = labelled[2]!.replace(/(?:\*\*|__)$/, '').trim();
        if (rest) {
          // "Question:" lines only count when they actually ask something.
          if (label.type !== 'question' || /\?\s*$/.test(rest) || /open/i.test(labelled[1]!)) add(label.type, rest, message, raw, label.confidence);
          listLabel = undefined;
        } else {
          listLabel = { type: label.type, confidence: Math.round((label.confidence - 0.1) * 100) / 100 };
        }
      } else if (listLabel && isListItem) {
        add(listLabel.type, body, message, raw, listLabel.confidence);
      } else {
        listLabel = undefined;
        for (const s of sentencesOf(body)) {
          if (DECISION_SENTENCE.test(s)) add('decision', s, message, s, 0.7);
          else if (
            message.role === 'user' &&
            userQuestions < MAX_USER_QUESTIONS &&
            s.endsWith('?') &&
            s.length >= 12 &&
            s.length <= 300 &&
            s.split(/\s+/).length >= 3 &&
            !REQUEST_START.test(s)
          ) {
            const before = out.length;
            add('question', s, message, s, 0.4);
            if (out.length > before) userQuestions++;
          }
        }
      }

      // Links anywhere in prose.
      for (const m of body.matchAll(MD_LINK)) {
        if (links >= MAX_LINKS) break;
        const url = m[2]!;
        if (seenUrls.has(url)) continue;
        seenUrls.add(url);
        links++;
        const text = m[1]!.trim();
        add('reference', text && !/^https?:/i.test(text) ? `${text}: ${url}` : url, message, m[0], 0.6, text && !/^https?:/i.test(text) ? text : linkTitle(url));
      }
      for (const m of body.replace(MD_LINK, ' ').matchAll(BARE_URL)) {
        if (links >= MAX_LINKS) break;
        const url = m[0].replace(/[.,;:!?]+$/, '');
        if (seenUrls.has(url)) continue;
        seenUrls.add(url);
        links++;
        add('reference', url, message, url, 0.6, linkTitle(url));
      }
    }
    if (message.role === 'user') previousUser = message;
  }
  return out;
}

function linkTitle(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname === '/' ? '' : u.pathname;
    return clip(`${u.hostname}${path}`, 90);
  } catch {
    return clip(url, 90);
  }
}

export const rulesExtractor: Extractor = {
  info: RULES_EXTRACTOR_INFO,
  async extract(conversation: Conversation, signal?: AbortSignal): Promise<ExtractedItem[]> {
    throwIfAborted(signal);
    return extractByRules(conversation);
  },
};
