// @vitest-environment happy-dom
import NotesApp from '../../src/components/notes/NotesApp';
import { beginning, NOTES, ticked } from '../../src/components/notes/sample';
import { byName, click, show, type } from './page';

describe('the notes on the laptop', () => {
  it('ticks one to-do in the text and leaves the others alone', () => {
    const text = '- [x] One\n- [ ] Two\n\nWords [ ] in between\n\n- [ ] Three';
    expect(ticked(text, 2, true)).toBe('- [x] One\n- [ ] Two\n\nWords [ ] in between\n\n- [x] Three');
    expect(ticked(text, 0, false)).toBe('- [ ] One\n- [ ] Two\n\nWords [ ] in between\n\n- [ ] Three');
  });

  it('shows how a note starts without marks', () => {
    expect(beginning(NOTES.find((n) => n.title.startsWith('Trail app'))!.text)).toMatch(/^Routes moved into the database after Offline route storage/);
    expect(NOTES.map((n) => n.text).join()).not.toContain('{{');
  });

  it('keeps a tick when the note is written in and read again', () => {
    show(<NotesApp />);
    click(byName('input', /Measure one offline region/));
    click(byName('button', 'Write'));
    const editor = byName('textarea', /Trail app: where it stands/) as HTMLTextAreaElement;
    expect(editor.value).toContain('- [x] Measure one offline region');
    type(editor, `${editor.value}\n\n## Later`);
    click(byName('button', 'Read'));
    expect(byName('h2', 'Later')).toBeTruthy();
  });

  it('follows a link to a chat, which knows the note, and comes back', () => {
    const page = show(<NotesApp />);
    click(byName('a', 'Offline route storage'));
    expect(page.textContent).toContain('A chat from Claude');
    expect(page.textContent).toContain('Linked from Trail app: where it stands');
    click(byName('button', 'Back to the note'));
    expect(byName('a', 'Offline route storage')).toBeTruthy();
  });
});
