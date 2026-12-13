// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { YapShelfDB } from '@yapshelf/core/db';
import AppRoute from '../../src/app/AppRoute';
import { DEMO_CONVERSATIONS } from '../../src/app/demo-data';
import { createWebBackend } from '../../src/app/web-backend';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function until(check: () => boolean, label: string): Promise<void> {
  for (let i = 0; i < 200; i++) {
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

  it('offers three ways in, loads demo data, and removes it again', async () => {
    const db = new YapShelfDB(`app-route-${Math.random()}`);
    const factory = () => createWebBackend({ db });
    await act(async () => {
      root.render(<AppRoute backendFactory={factory} />);
    });

    await until(() => container.textContent?.includes('Start your shelf') ?? false, 'the welcome screen');
    expect(container.textContent).toContain('Open an export or backup');
    expect(container.textContent).toContain('Try with demo data');
    expect(container.querySelector('a[href="/install/"]')).not.toBeNull();

    await act(async () => {
      button(container, 'Load demo data').click();
    });
    await until(() => container.querySelectorAll('.conv-list__row').length === DEMO_CONVERSATIONS.length, 'the demo conversations');
    expect(container.textContent).toContain('You are looking at demo data.');
    expect(container.textContent).toContain('Full workspace loads here');
    expect(container.textContent).toContain('Offline route storage');

    await act(async () => {
      button(container, 'Remove demo data').click();
    });
    await until(() => container.textContent?.includes('Start your shelf') ?? false, 'the welcome screen after removal');
    expect(container.textContent).toContain('Demo data removed');
  });
});
