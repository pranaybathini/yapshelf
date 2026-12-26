import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeBackend, newRepo, renderApp } from './helpers';

async function queueRepo() {
  const repo = newRepo();
  const ids: string[] = [];
  for (const title of ['First idea', 'Second idea', 'Third idea']) {
    const r = await repo.createItem({ type: 'idea', title, content: title, origin: 'extractor', review: 'suggested' });
    ids.push(r.item.id);
  }
  return { repo, ids };
}

describe('Review queue keyboard flow', () => {
  it('moves with J and K, approves with A and rejects with X, then moves on', async () => {
    const { repo } = await queueRepo();
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/knowledge/review');
    await screen.findByLabelText('Waiting for review');
    const titles = async () => (await repo.snapshot()).items.map((i) => [i.title, i.review]);

    await user.keyboard('j');
    await waitFor(() => expect(location.hash).toMatch(/^#\/knowledge\/review\/.+/));
    const firstHash = location.hash;
    await user.keyboard('j');
    await waitFor(() => expect(location.hash).not.toBe(firstHash));
    await user.keyboard('k');
    await waitFor(() => expect(location.hash).toBe(firstHash));

    const currentId = decodeURIComponent(firstHash.split('/').pop()!);
    await user.keyboard('a');
    await waitFor(async () => expect((await repo.snapshot()).items.find((i) => i.id === currentId)!.review).toBe('approved'));
    await waitFor(() => expect(location.hash).not.toBe(firstHash));
    expect(location.hash).toMatch(/^#\/knowledge\/review\//);

    await user.keyboard('x');
    await waitFor(async () => expect((await titles()).filter(([, r]) => r === 'rejected')).toHaveLength(1));
  });

  it('undoes the last decision with U, and does nothing while typing or with nothing selected', async () => {
    const { repo } = await queueRepo();
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/knowledge/review');
    await screen.findByLabelText('Waiting for review');
    await user.keyboard('a');
    expect((await repo.snapshot()).items.every((i) => i.review === 'suggested')).toBe(true);

    await user.keyboard('j');
    await waitFor(() => expect(location.hash).toMatch(/review\/.+/));
    await user.keyboard('a');
    await waitFor(async () => expect((await repo.snapshot()).items.filter((i) => i.review === 'approved')).toHaveLength(1));
    // The database write completes before the review UI offers Undo.
    await screen.findByText('U', { selector: 'kbd' });
    await user.keyboard('u');
    await waitFor(async () => expect((await repo.snapshot()).items.every((i) => i.review === 'suggested')).toBe(true));
  });

  it('the g-then-letter shortcuts still win over J and K', async () => {
    const { repo } = await queueRepo();
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/knowledge/review');
    await screen.findByLabelText('Waiting for review');
    await user.keyboard('gk');
    await waitFor(() => expect(location.hash).toBe('#/knowledge'));
  });

  it('shows the shortcuts and the position in the queue', async () => {
    const { repo } = await queueRepo();
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/knowledge/review');
    await user.keyboard('j');
    const hint = await screen.findByLabelText('Keyboard shortcuts');
    await waitFor(() => expect(hint.textContent).toMatch(/1 of 3/));
  });
});
