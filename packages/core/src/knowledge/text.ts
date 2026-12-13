/**
 * Small text helpers shared by the context package and the memory draft. Conversation and
 * item text is untrusted: these keep it from changing the structure of the Markdown we write.
 */

/** Collapses whitespace (newlines included) and clips to `max` characters. */
export function oneLine(text: string, max: number): string {
  const t = text.replace(/```[\s\S]*?```/g, ' (code) ').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, Math.max(0, max - 1)).trimEnd()}…` : t;
}

/**
 * Makes single-line text safe to place inside our own Markdown: escapes characters that
 * would start emphasis, code, links, HTML or tables, so a title cannot open a code span or
 * inject a heading or a link.
 */
export function inlineText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().replace(/([\\`*_[\]<>|#])/g, '\\$1');
}

/** The longest run of backticks or tildes in `text`, at any position. */
function longestRun(text: string, ch: '`' | '~'): number {
  let best = 0;
  let run = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ch) {
      run++;
      if (run > best) best = run;
    } else run = 0;
  }
  return best;
}

/**
 * Wraps untrusted text in a fenced block that the text cannot close: the fence is one
 * backtick longer than any backtick run inside (CommonMark closes a fence only with a run
 * at least as long). The info string is fixed by us.
 */
export function fence(text: string, info = 'text'): string {
  const n = Math.max(3, longestRun(text, '`') + 1);
  const f = '`'.repeat(n);
  return `${f}${info}\n${text.replace(/\s+$/, '')}\n${f}`;
}

/**
 * Quotes untrusted Markdown as a blockquote. Every line is prefixed, so headings, lists or
 * fences inside stay inside the quote; an unclosed fence is closed before the quote ends.
 */
export function blockquote(text: string): string {
  const body = closeOpenFence(text.replace(/\s+$/, ''));
  return body
    .split('\n')
    .map((l) => (l.length > 0 ? `> ${l}` : '>'))
    .join('\n');
}

const FENCE_LINE = /^ {0,3}(`{3,}|~{3,})/;

/** Appends a closing fence when `text` ends inside an open fenced block. */
export function closeOpenFence(text: string): string {
  let open: { ch: string; len: number } | undefined;
  for (const line of text.split('\n')) {
    const m = FENCE_LINE.exec(line);
    if (!m) continue;
    const run = m[1]!;
    if (!open) open = { ch: run[0]!, len: run.length };
    else if (run[0] === open.ch && run.length >= open.len && line.trim() === run) open = undefined;
  }
  return open ? `${text}\n${open.ch.repeat(open.len)}` : text;
}

/**
 * Clips Markdown to at most `max` characters at a line boundary (or a word boundary when a
 * single line is longer), never leaving a fence open, and says how much was left out.
 */
export function clipMarkdown(text: string, max: number): { text: string; clipped: boolean } {
  if (text.length <= max) return { text, clipped: false };
  const budget = Math.max(0, max - 40); // room for the closing fence and the note
  let cut = text.lastIndexOf('\n', budget);
  if (cut < budget * 0.5) cut = text.lastIndexOf(' ', budget);
  if (cut <= 0) cut = budget;
  const kept = closeOpenFence(text.slice(0, cut).replace(/\s+$/, ''));
  return { text: `${kept}\n[… ${text.length - cut} more characters]`, clipped: true };
}
