// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { canHighlight, languageOf, tokenize } from '../src/markdown/syntax';

describe('code tokenizer', () => {
  const kinds = (code: string, lang: string) => tokenize(code, lang).filter((t) => t.kind).map((t) => [t.kind, t.text]);

  it('finds keywords, strings, numbers, comments and calls', () => {
    expect(kinds('const n = add(1, "a"); // done', 'ts')).toEqual([
      ['keyword', 'const'],
      ['fn', 'add'],
      ['number', '1'],
      ['string', '"a"'],
      ['comment', '// done'],
    ]);
  });

  it('uses # for Python and -- for SQL comments', () => {
    expect(kinds('x = 1  # one', 'python')).toContainEqual(['comment', '# one']);
    expect(kinds('select 1 -- one', 'sql')).toContainEqual(['comment', '-- one']);
  });

  it('never loses or changes a character', () => {
    const code = 'if (a < b) { return "x\\"y"; }\n/* c */ 0xff';
    expect(tokenize(code, 'js').map((t) => t.text).join('')).toBe(code);
  });

  it('leaves oversized input as plain text', () => {
    expect(tokenize('a'.repeat(30_000), 'js')).toHaveLength(1);
  });

  it('only claims languages it knows', () => {
    expect(canHighlight('Brainfuck')).toBe(false);
    expect(canHighlight('ts')).toBe(true);
    expect(canHighlight(undefined)).toBe(false);
    expect(languageOf('hljs language-rust')).toBe('rust');
  });
});
