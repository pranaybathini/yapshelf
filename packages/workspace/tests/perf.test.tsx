import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeBackend, newRepo, renderApp, syntheticConversations } from './helpers';

describe('render performance smoke test', () => {
  it('renders the conversation list for 3,000 conversations with only visible rows in the DOM', async () => {
    const repo = newRepo();
    await repo.save(syntheticConversations(3000));
    const started = performance.now();
    await renderApp(makeBackend(repo), '#/conversations');
    const list = await screen.findByRole('listbox', { name: 'Conversations' });
    const rendered = performance.now() - started;
    const options = within(list).getAllByRole('option');
    expect(options.length).toBeGreaterThan(0);
    expect(options.length).toBeLessThan(60);
    // Newest first: the last synthetic conversation has the latest timestamp.
    expect(options[0]!.textContent).toContain('Synthetic conversation 2999');
    expect(screen.getByText(/3,000 conversations/)).toBeTruthy();
    // Generous bound: catches accidental full-list rendering, not micro-regressions.
    expect(rendered).toBeLessThan(5000);
  });
});
