/**
 * A small, dependency-free tokenizer for code blocks. It handles comments, strings, numbers,
 * keywords and calls for the languages people paste most. The result is plain data, rendered by
 * React as text spans, so nothing from a conversation is ever treated as HTML.
 */
export type TokenKind = 'comment' | 'string' | 'number' | 'keyword' | 'fn';
export interface Token {
  text: string;
  kind?: TokenKind;
}

const COMMON =
  'if else for while do return break continue switch case default try catch finally throw new class extends implements interface type enum import export from as const let var function async await yield static public private protected readonly void null true false undefined this super in of typeof instanceof delete with def lambda pass None True False and or not is elif except raise global nonlocal fn mut impl struct trait use pub match loop where self mod crate package func go defer chan select range map nil then fi done echo select from where insert update create table join group order by limit having values set into';

const KEYWORDS = new Set(COMMON.split(/\s+/));

const LANGUAGES = new Set([
  'js', 'javascript', 'jsx', 'ts', 'typescript', 'tsx', 'json', 'py', 'python', 'sh', 'bash', 'shell', 'zsh', 'sql', 'rust', 'rs', 'go',
  'java', 'c', 'cpp', 'c++', 'cs', 'csharp', 'kotlin', 'swift', 'php', 'ruby', 'rb', 'yaml', 'yml', 'toml', 'css', 'scss', 'dart', 'lua',
]);

/** True when the fence names a language this tokenizer understands. */
export function canHighlight(lang: string | undefined): boolean {
  return !!lang && LANGUAGES.has(lang.toLowerCase());
}

/** Language from a `language-xyz` class name. */
export function languageOf(className: string | undefined): string | undefined {
  return /(?:^|\s)language-([\w+#-]+)/.exec(className ?? '')?.[1];
}

const HASH_COMMENT = new Set(['py', 'python', 'sh', 'bash', 'shell', 'zsh', 'ruby', 'rb', 'yaml', 'yml', 'toml']);
const MAX = 20_000;

export function tokenize(code: string, lang: string): Token[] {
  if (code.length > MAX) return [{ text: code }];
  const l = lang.toLowerCase();
  const hash = HASH_COMMENT.has(l);
  const dashes = l === 'sql' || l === 'lua';
  const slashes = !hash && l !== 'sql' && l !== 'json';
  const out: Token[] = [];
  let plain = '';
  const flush = () => {
    if (plain) out.push({ text: plain });
    plain = '';
  };
  const push = (text: string, kind: TokenKind) => {
    flush();
    out.push({ text, kind });
  };
  let i = 0;
  while (i < code.length) {
    const ch = code[i]!;
    const two = code.slice(i, i + 2);
    if ((slashes && two === '//') || (hash && ch === '#') || (dashes && two === '--')) {
      const end = code.indexOf('\n', i);
      const stop = end === -1 ? code.length : end;
      push(code.slice(i, stop), 'comment');
      i = stop;
    } else if (slashes && two === '/*') {
      const end = code.indexOf('*/', i + 2);
      const stop = end === -1 ? code.length : end + 2;
      push(code.slice(i, stop), 'comment');
      i = stop;
    } else if (ch === '"' || ch === "'" || (ch === '`' && l !== 'sql')) {
      let j = i + 1;
      while (j < code.length && code[j] !== ch && !(code[j] === '\n' && ch !== '`')) {
        if (code[j] === '\\') j++;
        j++;
      }
      const stop = Math.min(code.length, j + 1);
      push(code.slice(i, stop), 'string');
      i = stop;
    } else if (/[0-9]/.test(ch) && !/[\w$]/.test(code[i - 1] ?? '')) {
      const m = /^(?:0x[\da-f]+|\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?)/i.exec(code.slice(i))!;
      push(m[0], 'number');
      i += m[0].length;
    } else if (/[A-Za-z_$]/.test(ch)) {
      const m = /^[\w$]+/.exec(code.slice(i))![0];
      const next = code[i + m.length];
      if (KEYWORDS.has(m) || (l === 'sql' && KEYWORDS.has(m.toLowerCase()))) push(m, 'keyword');
      else if (next === '(') push(m, 'fn');
      else plain += m;
      i += m.length;
    } else {
      plain += ch;
      i++;
    }
  }
  flush();
  return out;
}
