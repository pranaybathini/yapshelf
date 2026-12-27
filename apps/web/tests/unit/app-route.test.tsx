// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { YapShelfDB } from '@yapshelf/core/db';
import AppRoute from '../../src/app/AppRoute';
import { DEMO_CONVERSATIONS, DEMO_PROJECTS } from '../../src/app/demo-data';
import { parseOnMainThread } from '../../src/app/importer';
import { createWebBackend } from '../../src/app/web-backend';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// A busy computer can take a few seconds to load the workspace.
vi.setConfig({ testTimeout: 20_000 });

async function until(check: () => boolean, label: string): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (check()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
  throw new Error(`Timed out waiting for ${label}`);
}

function button(container: HTMLElement, text: string): HTMLButtonElement {
  const found = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
  if (!found) throw new Error(`No button “${text}”`);
  return found;
}

describe('AppRoute', () => {
  let container: HTMLElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('offers three ways in, shows the workspace on demo data, and removes it again', async () => {
    history.replaceState(null, '', '#/');
    const db = new YapShelfDB(`app-route-${Math.random()}`);
    const factory = () => createWebBackend({ db, parse: parseOnMainThread, pickDirectory: null });
    await act(async () => {
      root.render(<AppRoute backendFactory={factory} />);
    });

    await until(() => container.textContent?.includes('Start your shelf') ?? false, 'the welcome screen');
    expect(container.textContent).toContain('Open an export or backup');
    expect(container.textContent).toContain('Try with demo data');
    expect(container.querySelector('a[href^="https://chromewebstore.google.com/detail/"]')).not.toBeNull();
    expect(container.querySelectorAll('main')).toHaveLength(1);

    await act(async () => {
      button(container, 'Load demo data').click();
    });
    // The shared workspace mounts on the same library and shows the demo data.
    await until(() => container.querySelector('nav[aria-label="Workspace"]') !== null, 'the workspace');
    const newest = [...DEMO_CONVERSATIONS].sort((a, b) => a.daysAgo - b.daysAgo)[0]!.title;
    await until(() => container.textContent?.includes(newest) ?? false, 'the newest demo conversation on Home');
    expect(container.textContent).toContain('You are looking at demo data.');
    // One strip, not two on top of each other, with a way to the pages worth trying.
    expect(container.textContent).not.toContain('Demo data loaded');
    const tries = [...container.querySelectorAll('.demo-banner a')].map((a) => a.getAttribute('href'));
    expect(tries).toEqual(['#/graph', '#/notes', '#/diagrams']);
    expect(container.textContent).toContain(DEMO_PROJECTS[0]!.name);
    // One main landmark: the workspace's own.
    expect(container.querySelectorAll('main')).toHaveLength(1);
    expect(container.querySelector('main')?.id).toBe('ys-main');

    await act(async () => {
      button(container, 'Remove demo data').click();
    });
    await until(() => container.textContent?.includes('Start your shelf') ?? false, 'the welcome screen after removal');
    expect(container.textContent).toContain('Demo data removed');
    expect(container.querySelector('nav[aria-label="Workspace"]')).toBeNull();
  });

  it('opens the workspace straight away when the library already has conversations', async () => {
    history.replaceState(null, '', '#/conversations');
    const db = new YapShelfDB(`app-route-${Math.random()}`);
    const factory = () => createWebBackend({ db, parse: parseOnMainThread, pickDirectory: null });
    const { seedDemoLibrary } = await import('../../src/app/demo');
    await seedDemoLibrary(factory().repo);
    await act(async () => {
      root.render(<AppRoute backendFactory={factory} />);
    });
    await until(() => container.querySelector('h1')?.textContent === 'Library', 'the library page');
    expect(container.textContent).not.toContain('Start your shelf');
  });

  const open = async (hash: string, fill?: (repo: ReturnType<typeof createWebBackend>['repo']) => Promise<unknown>) => {
    history.replaceState(null, '', hash);
    const db = new YapShelfDB(`app-route-${Math.random()}`);
    const factory = () => createWebBackend({ db, parse: parseOnMainThread, pickDirectory: null });
    await fill?.(factory().repo);
    await act(async () => {
      root.render(<AppRoute backendFactory={factory} />);
    });
  };
  const workspace = () => container.querySelector('nav[aria-label="Workspace"]') !== null;

  it.each([
    ['note', (repo) => repo.createItem({ type: 'note', title: 'Shed', content: 'Paint it' })],
    ['diagram', (repo) => repo.createSketch({ title: 'Water route' })],
    ['project', (repo) => repo.createProject({ name: 'Garden' })],
  ] satisfies [string, (repo: ReturnType<typeof createWebBackend>['repo']) => Promise<unknown>][])('shows a library that has only a %s in it', async (_, fill) => {
    await open('#/', fill);
    await until(workspace, 'the workspace');
    expect(container.textContent).not.toContain('Start your shelf');
  });

  it('opens the page an address asks for, also in an empty library', async () => {
    await open('#/notes');
    await until(() => container.querySelector('h1')?.textContent === 'Notes', 'the notes page');
  });

  it('lets you start with nothing, to write or draw', async () => {
    await open('#/');
    await until(() => container.textContent?.includes('Start your shelf') ?? false, 'the welcome screen');
    await act(async () => {
      button(container, 'Open an empty shelf').click();
    });
    await until(workspace, 'the workspace');
  });
});
