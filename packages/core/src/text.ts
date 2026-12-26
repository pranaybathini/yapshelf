/** What counts as a word, and which part of a message is prose. Shared by the counts and the word cloud. */

export const CJK = /[぀-ヿ㐀-䶿一-鿿가-힯]/gu;
export const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu;
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})/;

/**
 * Takes out what is written in a message without being said: the addresses of links, LaTeX commands and
 * HTML tags. Otherwise two CVs are "about" textbf and itemize, and a picture is about its file name.
 */
export function withoutMarkup(text: string): string {
  return text
    .replace(/\bhttps?:\/\/[^\s<>()[\]]+/gi, ' ')
    .replace(/\\(?:begin|end)\*?\{[^{}\n]{0,40}\}/g, ' ')
    .replace(/\\[a-z]+\*?/gi, ' ')
    .replace(/<\/?[a-z][a-z0-9-]{0,30}(?:\s[^<>\n]{0,300})?>/gi, ' ');
}

/** Splits Markdown into prose and fenced code. An unclosed fence runs to the end, as in CommonMark. */
export function splitCode(text: string): { prose: string; code: string; blocks: number; lines: number } {
  const prose: string[] = [];
  const code: string[] = [];
  let blocks = 0;
  let lines = 0;
  let fence: string | undefined;
  for (const line of text.split('\n')) {
    if (fence === undefined) {
      const open = FENCE_OPEN.exec(line);
      if (open) {
        fence = open[1]!;
        blocks++;
      } else prose.push(line);
    } else if (new RegExp(`^ {0,3}${fence[0] === '`' ? '`' : '~'}{${fence.length},}\\s*$`).test(line)) {
      fence = undefined;
    } else {
      code.push(line);
      lines++;
    }
  }
  return { prose: prose.join('\n'), code: code.join('\n'), blocks, lines };
}
