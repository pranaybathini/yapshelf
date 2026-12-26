import type { Conversation } from './schema';

/**
 * A chat saved from its page is turned back from HTML into Markdown, so "* One" in an export can be
 * "-   One" in the saved copy. These functions tell such a difference in writing from a change.
 */

const FENCE = /^\s*(?:>\s*)*(`{3,}|~{3,})/;
const RULE = /^(?:(?:\* ?){3,}|(?:- ?){3,}|(?:_ ?){3,})$/;
const TABLE_LINE = /^\|? ?:?-+:? ?(?:\| ?:?-+:? ?)*\|?$/;
const FORMULA = /^(?:\\\[|\$\$)(.*?)(?:\\\]|\$\$)?$/;

/** A row of a table, with or without its outer lines. */
const row = (text: string) => `|${text.replace(/^\| ?/, '').replace(/ ?(?<!\\)\|$/, '').replace(/ ?\| ?/g, '|')}|`;

/** The paragraphs, list items, headings and table rows of a text, each on one line. */
function blocksOf(lines: string[]): string[] {
  const blocks: string[] = [];
  // Whether a plain line goes on with the last block, and whether the lines are rows of a table.
  let open = false;
  let table = false;
  const add = (text: string, more = false) => {
    blocks.push(text);
    open = more;
  };
  for (const line of lines) {
    const all = line.replace(/\s+/g, ' ').trim();
    const quote = /^(?:> ?)+/.exec(all)?.[0] ?? '';
    const text = all.slice(quote.length).replace(/ ?\\$/, '');
    const list = /^(?:[-*+] )+/.exec(text)?.[0] ?? '';
    if (!text) open = table = false;
    else if (RULE.test(text)) add('---');
    else if (text.includes('|') && TABLE_LINE.test(text)) {
      if (blocks.length && !blocks.at(-1)!.startsWith('|')) add(row(blocks.pop()!));
      table = true;
    } else if (table || text.startsWith('|')) add(row(text));
    else if (/^(?:\\\[|\\\]|\$\$)/.test(text)) {
      const formula = FORMULA.exec(text)?.[1]?.trim();
      add('$$');
      if (formula) blocks.push(formula, '$$');
    } else if (list) add('- '.repeat(list.length / 2) + text.slice(list.length), true);
    else if (/^\d{1,9}[.)] /.test(text)) add(text.replace(/^(\d+)[.)]/, '$1.'), true);
    else if (/^#{1,6} /.test(text)) add(text);
    else if (open) blocks.push(`${blocks.pop()} ${text}`);
    else add((quote && '> ') + text, true);
  }
  return blocks;
}

const address = (url: string) => url.replace(/\/$/, '');

/** One block without its escapes, emphasis and ways to write a link. */
function plainBlock(block: string): string {
  return (
    block
      // Formulas: \(x\) in an export is $x$ in a copy of the page.
      .replace(/\\\( ?| ?\\\)/g, '$')
      .replace(/<(https?:\/\/[^\s<>]+)>/g, (_, url: string) => address(url))
      .replace(/(!?)\[([^[\]]*)\]\(([^\s()]+)(?: "[^"]*")?\)/g, (_, picture: string, label: string, url: string) => {
        const words = label.replace(/\\(?=[!-/:-@[-`{-~])/g, '');
        return !picture && address(words) === address(url) ? address(url) : `${picture}${words} (${address(url)})`;
      })
      .replace(/\\([!-/:-@[-`{-~])/g, '$1')
      // Signs around a word are emphasis; 2*3, 5 * 3 and snake_case keep theirs.
      .replace(/(^|[^\p{L}\p{N}*_~])[*_~]+(?=[^\s*_~])/gu, '$1')
      .replace(/([^\s*_~])[*_~]+(?=$|[^\p{L}\p{N}*_~])/gu, '$1')
  );
}

const plainProse = (lines: string[]) => blocksOf(lines).map(plainBlock).join('\n');

/** A message with one way of writing for everything. Code is kept as it is. */
function plain(markdown: string): string {
  const parts: string[] = [];
  let prose: string[] = [];
  let fence = '';
  let indent = 0;
  for (const line of markdown.split('\n')) {
    const mark = FENCE.exec(line)?.[1];
    if (fence) {
      if (mark?.startsWith(fence) && line.trim() === mark) {
        fence = '';
        parts.push('```');
        // A block inside a list is indented as a whole.
      } else parts.push(line.slice(Math.min(indent, line.search(/\S|$/))).trimEnd());
    } else if (mark) {
      parts.push(plainProse(prose), '```');
      prose = [];
      fence = mark;
      indent = line.search(/\S/);
    } else prose.push(line);
  }
  parts.push(plainProse(prose));
  return parts.join('\n');
}

/** True when two texts have the same words and layout, and differ at most in how the Markdown is written. */
export function sameWords(a: string, b: string): boolean {
  return a === b || plain(a) === plain(b);
}

/** The incoming copy, with the saved text of every message whose words did not change. */
export function withSavedText(saved: Conversation, incoming: Conversation): Conversation {
  const before = new Map(saved.messages.map((m) => [m.id, m]));
  let kept = false;
  const messages = incoming.messages.map((m) => {
    const old = before.get(m.id);
    if (!old || old.role !== m.role || old.content === m.content || !sameWords(old.content, m.content)) return m;
    kept = true;
    return { ...m, content: old.content };
  });
  return kept ? { ...incoming, messages } : incoming;
}
