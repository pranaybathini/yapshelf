// @vitest-environment happy-dom
import type { SaveTabResponse } from '../../src/core/protocol';
import { saveNotice } from '../../src/core/notice';
import { createNotice } from '../../src/ui/notice';

const saved = (extra: Partial<Extract<SaveTabResponse, { ok: true }>> = {}): SaveTabResponse => ({
  ok: true, id: 'chatgpt:1', title: 'Maps', messageCount: 2, status: 'added', complete: true, warnings: [], ...extra,
});

describe('what a save says on the page', () => {
  it('says the chat is saved, updated or unchanged', () => {
    expect(saveNotice(saved())).toEqual({ tone: 'ok', text: 'Saved to YapShelf: 2 messages.' });
    expect(saveNotice(saved({ status: 'updated', messageCount: 1 }))).toEqual({ tone: 'ok', text: 'Updated in YapShelf: 1 message.' });
    expect(saveNotice(saved({ status: 'unchanged' }))).toEqual({ tone: 'ok', text: 'Already saved in YapShelf. No changes found.' });
  });

  it('says what is missing and how to get it', () => {
    expect(saveNotice(saved({ imageNote: '3 pictures could not be saved. Only the reference was kept.', requestImageRetry: true }))).toEqual({
      tone: 'warn',
      text: 'Saved to YapShelf: 2 messages. 3 pictures could not be saved. Open the chat in YapShelf and choose Load pictures.',
    });
    expect(saveNotice(saved({ imageNote: '1 picture could not be saved. Only the reference was kept.' })).text).toBe(
      'Saved to YapShelf: 2 messages. 1 picture could not be saved. Only the reference was kept.',
    );
    expect(saveNotice(saved({ complete: false, warnings: ['Earlier messages may be missing.'] }))).toEqual({
      tone: 'warn', text: 'Saved to YapShelf: 2 messages. Earlier messages may be missing.',
    });
  });

  it('never says saved when it was not', () => {
    expect(saveNotice({ ok: false, error: 'ChatGPT is still writing a reply.' })).toEqual({ tone: 'error', text: 'ChatGPT is still writing a reply.' });
    expect(saveNotice(saved({ review: true }))).toMatchObject({ tone: 'warn', text: expect.stringContaining('has not changed') });
  });
});

describe('the note on the page', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('shows one note at a time as text, and goes away by itself', () => {
    const note = createNotice(document);
    note.show({ tone: 'busy', text: 'Saving this chat…' });
    vi.advanceTimersByTime(30_000);
    expect(note.root.querySelector('[role="status"]')!.textContent).toContain('Saving this chat…');
    note.show({ tone: 'ok', text: 'Saved <b>now</b>' });
    expect(note.root.querySelectorAll('.note')).toHaveLength(1);
    expect(note.root.querySelector('[role="status"]')!.textContent).toContain('Saved <b>now</b>');
    expect(note.root.querySelector('b')).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(note.root.querySelectorAll('.note')).toHaveLength(0);
  });

  it('can be closed', () => {
    const note = createNotice(document);
    note.show({ tone: 'warn', text: 'Something is missing' });
    note.root.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click();
    expect(note.root.querySelectorAll('.note')).toHaveLength(0);
  });
});
