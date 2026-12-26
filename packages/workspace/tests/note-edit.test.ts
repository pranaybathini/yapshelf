import { describe, expect, it } from 'vitest';
import { lineMarked, linkBeingTyped, nextLine, taskTicked, wrapped, type Edit } from '../src/views/notes/edit';

/** The text after an edit, with the selection between bars. */
const done = (value: string, e: Edit) => {
  const text = value.slice(0, e.from) + e.text + value.slice(e.to);
  return `${text.slice(0, e.select[0])}|${text.slice(...e.select)}|${text.slice(e.select[1])}`;
};

describe('formatting a note', () => {
  it('puts marks around the selection and takes them away again', () => {
    expect(done('one two', wrapped('one two', 4, 7, '**'))).toBe('one **|two|**');
    expect(done('one **two**', wrapped('one **two**', 6, 9, '**'))).toBe('one |two|');
    expect(done('one ', wrapped('one ', 4, 4, '_'))).toBe('one _||_');
  });

  it('marks every selected line, changes one mark for another and takes it away', () => {
    expect(done('a\nb\nc', lineMarked('a\nb\nc', 0, 3, '- '))).toBe('|- a\n- b|\nc');
    expect(done('- a\n  - b', lineMarked('- a\n  - b', 0, 9, '- [ ] '))).toBe('|- [ ] a\n  - [ ] b|');
    expect(done('## a', lineMarked('## a', 4, 4, '## '))).toBe('a||');
    expect(done('', lineMarked('', 0, 0, '> '))).toBe('> ||');
  });

  it('goes on with a list on the next line and ends it on an empty one', () => {
    const after = (value: string) => {
      const e = nextLine(value, value.length);
      return e && done(value, e);
    };
    expect(after('- beans')).toBe('- beans\n- ||');
    expect(after('  3. beans')).toBe('  3. beans\n  4. ||');
    expect(after('- [x] beans')).toBe('- [x] beans\n- [ ] ||');
    expect(after('- beans\n- ')).toBe('- beans\n||');
    expect(after('beans')).toBeUndefined();
  });

  it('sees a link that is being typed, only right before the caret', () => {
    expect(linkBeingTyped('see [[bean be', 13)).toEqual({ from: 4, query: 'bean be' });
    expect(linkBeingTyped('see [[bean]] be', 15)).toBeUndefined();
    expect(linkBeingTyped('[[a\nb', 5)).toBeUndefined();
    expect(linkBeingTyped(`[[${'x'.repeat(80)}`, 82)).toBeUndefined();
  });
});

describe('ticking a to-do while reading', () => {
  const note = ['# Beds', '- [ ] Sow', '```', '- [ ] not a to-do', '```', '> 1. [x] Mend', '  * [ ] Water [ ] twice', '- [ ]'].join('\n');

  it('changes only the mark of that to-do', () => {
    expect(taskTicked(note, 0, true)).toBe(note.replace('- [ ] Sow', '- [x] Sow'));
    expect(taskTicked(note, 1, false)).toBe(note.replace('[x] Mend', '[ ] Mend'));
    expect(taskTicked(note, 2, true)).toBe(note.replace('* [ ] Water', '* [x] Water'));
  });

  it('changes nothing when there is no such to-do, or it is already so', () => {
    expect(taskTicked(note, 3, true)).toBe(note);
    expect(taskTicked(note, 0, false)).toBe(note);
  });
});
