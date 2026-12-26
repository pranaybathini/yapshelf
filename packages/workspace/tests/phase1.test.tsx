import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { ContextMeter, windowLabel } from '../src/components/ContextMeter';
import { changedSince, LAST_EXPORT_KEY, lastExportAt, noteExport } from '../src/data/export-state';
import { APPEARANCE_KEY } from '../src/theme';
import { go, makeBackend, newRepo, renderApp, seedFixtures } from './helpers';

describe('context meter', () => {
  it('says it is an estimate and reports the share of the window', () => {
    render(<ContextMeter tokens={12_800} window={128_000} />);
    expect(screen.getByRole('meter').getAttribute('aria-valuenow')).toBe('10');
    expect(screen.getByText(/≈ 12,800 tokens, 10% of 128K/)).toBeTruthy();
    expect(screen.getByText(/Estimated/)).toBeTruthy();
  });

  it('warns near and over the limit', () => {
    const { rerender } = render(<ContextMeter tokens={100_000} window={128_000} />);
    expect(screen.getByText(/Close to the limit/)).toBeTruthy();
    rerender(<ContextMeter tokens={200_000} window={128_000} />);
    expect(screen.getByText(/Too long to paste whole/)).toBeTruthy();
    expect(screen.getByRole('meter').getAttribute('aria-valuenow')).toBe('100');
  });

  it('remembers the window you pick', async () => {
    const user = userEvent.setup();
    const { updateAppearance } = await import('../src/theme');
    let picked = 0;
    render(<ContextMeter tokens={10} window={128_000} onChange={(w) => { picked = w; updateAppearance({ contextWindow: w }); }} />);
    await user.selectOptions(screen.getByLabelText('Context window size'), '200000');
    expect(picked).toBe(200_000);
    expect(JSON.parse(localStorage.getItem(APPEARANCE_KEY)!).contextWindow).toBe(200_000);
    expect(windowLabel(1_000_000)).toBe('1M');
  });
});

describe('incremental export', () => {
  it('counts everything when nothing was exported yet, then only later changes', () => {
    expect(lastExportAt()).toBeUndefined();
    expect(changedSince({ savedAt: 5 }, undefined)).toBe(true);
    noteExport(100);
    expect(localStorage.getItem(LAST_EXPORT_KEY)).toBe('100');
    expect(lastExportAt()).toBe(100);
    expect(changedSince({ savedAt: 50 }, 100)).toBe(false);
    expect(changedSince({ savedAt: 50, updatedAt: 150 }, 100)).toBe(true);
    expect(changedSince({ savedAt: 200 }, 100)).toBe(true);
  });

  it('the Export Center exports only what changed, and remembers when', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    const backend = makeBackend(repo);
    const user = userEvent.setup();
    await renderApp(backend);
    await go('#/export');
    const scope = await screen.findByLabelText('Scope');
    await user.selectOptions(scope, 'changed');
    const status = await screen.findByText(/tokens \(estimate\)/);
    expect(status.textContent).toMatch(/conversations?, .* words/);

    await user.click(screen.getByRole('button', { name: /^Download$/ }));
    await waitFor(() => expect(backend.downloads).toHaveLength(1));
    expect(lastExportAt()).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByText(/Nothing new or changed/)).toBeTruthy());
    expect(screen.getByRole('button', { name: /^Download$/ }).hasAttribute('disabled')).toBe(true);
  });
});

describe('Export Center provider scope', () => {
  it('offers every source in the library and exports only the chosen one', async () => {
    const repo = newRepo();
    const [first] = await seedFixtures(repo);
    await repo.save([{ ...first!, id: 'gemini:plan', provider: 'gemini', sourceId: 'plan', title: 'Planting plan', url: undefined }]);
    const backend = makeBackend(repo);
    const user = userEvent.setup();
    await renderApp(backend);
    await go('#/export');
    await user.selectOptions(await screen.findByLabelText('Scope'), 'provider');
    const provider = screen.getByLabelText('Provider');
    expect(within(provider).getAllByRole('option').map((o) => o.textContent)).toEqual(['ChatGPT', 'Claude', 'Gemini']);
    await user.selectOptions(provider, 'gemini');
    expect(screen.getByText(/^1 conversation,/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^Download$/ }));
    await waitFor(() => expect(backend.downloads).toHaveLength(1));
    expect(backend.downloads[0]!.fileName).toContain('Planting plan');
  });
});

describe('Export Center notes vault', () => {
  it('downloads a zip of linked notes built from the library', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    const backend = makeBackend(repo);
    const user = userEvent.setup();
    await renderApp(backend);
    await go('#/export');
    await user.click(await screen.findByRole('button', { name: /Download notes vault/ }));
    await waitFor(() => expect(backend.downloads).toHaveLength(1));
    expect(backend.downloads[0]!.fileName).toMatch(/^yapshelf-vault-.*\.zip$/);
  });
});

describe('Insights', () => {
  it('shows totals, sources and the longest conversations', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    await renderApp(makeBackend(repo));
    await go('#/insights');
    expect(await screen.findByRole('heading', { level: 1, name: 'Insights' })).toBeTruthy();
    const tiles = screen.getByText('Conversations', { selector: 'dt' }).closest('dl')!;
    expect(within(tiles).getByText('Tokens')).toBeTruthy();
    expect(screen.getByRole('list', { name: /saved in each of the last twelve months/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Longest conversations' })).toBeTruthy();
    expect(screen.getByText(/Nothing is sent anywhere/)).toBeTruthy();
  });

  it('explains itself on an empty library', async () => {
    await renderApp(makeBackend(newRepo()));
    await go('#/insights');
    expect(await screen.findByText('Nothing to measure yet')).toBeTruthy();
  });
});

describe('saved searches', () => {
  it('says when nothing has every word, and shows the closest chats', async () => {
    const user = userEvent.setup();
    const repo = newRepo();
    await seedFixtures(repo);
    await renderApp(makeBackend(repo));
    await go('#/search');
    const box = await screen.findByRole('searchbox', { name: 'Search' });
    await user.type(box, 'ownership');
    await screen.findAllByText('Message');
    expect(screen.queryByText(/Nothing has all of these words/)).toBeNull();
    await user.type(box, ' zanzibar');
    expect(await screen.findByText(/Nothing has all of these words/)).toBeTruthy();
    expect(screen.getAllByText('Message').length).toBeGreaterThan(0);
  });

  it('saves a search, reuses it, and removes it', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo));
    await go('#/search');
    const box = await screen.findByRole('searchbox', { name: 'Search' });
    await user.type(box, 'closure');
    await user.click(screen.getByRole('button', { name: 'Save this search' }));
    expect(screen.getByRole('button', { name: 'Saved' }).hasAttribute('disabled')).toBe(true);
    const list = screen.getByRole('list', { name: /Saved searches/ });
    expect(JSON.parse(localStorage.getItem('yapshelf.savedSearches')!)).toHaveLength(1);

    await user.clear(box);
    await user.click(within(list).getByRole('button', { name: 'closure' }));
    expect((box as HTMLInputElement).value).toBe('closure');

    await user.click(screen.getByRole('button', { name: 'Remove saved search closure' }));
    expect(screen.queryByRole('list', { name: /Saved searches/ })).toBeNull();
  });

  it('keeps one copy of the same search and ignores empty ones', async () => {
    const { saveSearch, resetSavedSearches } = await import('../src/data/saved-searches');
    saveSearch({ query: '  ' });
    saveSearch({ query: 'Kafka' }, 1);
    saveSearch({ query: 'kafka ' }, 2);
    saveSearch({ query: 'kafka', provider: 'claude' }, 3);
    resetSavedSearches();
    const stored = JSON.parse(localStorage.getItem('yapshelf.savedSearches')!);
    expect(stored.map((s: { query: string }) => s.query)).toEqual(['kafka', 'kafka']);
  });
});

describe('Context package from the library', () => {
  it('builds a brief from picked conversations and shows its size against the window', async () => {
    const repo = newRepo();
    const seeded = await seedFixtures(repo);
    const ids = seeded.slice(0, 2).map((c) => c.id);
    const backend = makeBackend(repo);
    const user = userEvent.setup();
    await renderApp(backend, `#/context?c=${ids.map(encodeURIComponent).join(',')}`);
    const text = await screen.findByLabelText('Context package text');
    expect(text.textContent).toContain('Context from selected conversations');
    expect(screen.getByText(/≈ [\d,]+ tokens, [\d,]+ characters/)).toBeTruthy();
    expect(screen.getByRole('meter')).toBeTruthy();
    await user.selectOptions(screen.getByLabelText('Keep it under'), '2000');
    await user.click(screen.getByRole('button', { name: 'Download .md' }));
    expect(backend.downloads[0]!.fileName).toBe('Context from selected conversations.md');
  });

  it('the Conversations bulk bar opens it for the picked conversations', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/conversations');
    await user.click((await screen.findAllByTestId('row-pick'))[0]!);
    await user.click(await screen.findByRole('button', { name: 'Context' }));
    await waitFor(() => expect(location.hash).toMatch(/^#\/context\?c=/));
  });
});
