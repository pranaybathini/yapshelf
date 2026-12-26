import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeBackend, newRepo, renderApp, syntheticConversations } from './helpers';

const pane = () => document.querySelector<HTMLElement>('.ys-desk-content')!;
const scrollTo = (top: number) =>
  act(async () => {
    pane().scrollTop = top;
    pane().dispatchEvent(new Event('scroll'));
  });

/** Follows a link as a browser does: a new history entry without a state. happy-dom would keep the old state. */
const go = (hash: string) =>
  act(async () => {
    history.pushState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });

describe('where a page starts', () => {
  async function open(hash: string) {
    const repo = newRepo();
    await repo.save(syntheticConversations(4));
    await renderApp(makeBackend(repo), hash);
  }

  it('is the top, also after a long page', async () => {
    await open('#/insights');
    await scrollTo(700);
    await go('#/settings');
    expect(pane().scrollTop).toBe(0);
    await scrollTo(300);
    await go('#/insights/words');
    expect(pane().scrollTop).toBe(0);
  });

  it('is where you left it when you go back', async () => {
    await open('#/insights');
    await scrollTo(700);
    await go('#/settings');
    await scrollTo(120);
    await act(async () => history.back());
    await waitFor(() => expect(location.hash).toBe('#/insights'));
    await waitFor(() => expect(pane().scrollTop).toBe(700));
    await act(async () => history.forward());
    await waitFor(() => expect(pane().scrollTop).toBe(120));
  });

  it('does not move when only something on the page changes', async () => {
    await open('#/insights/words');
    await scrollTo(200);
    await go('#/insights/words?w=garden');
    expect(pane().scrollTop).toBe(200);
  });
});
