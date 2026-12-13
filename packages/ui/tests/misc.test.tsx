import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IconButton, Panel, ToastProvider, useToast, visibleRange, VirtualListbox } from '../src/index';

describe('VirtualListbox', () => {
  it('renders only the visible window of a long list', () => {
    const onActivate = vi.fn();
    render(
      <VirtualListbox
        label="Conversations"
        count={5000}
        rowHeight={60}
        fallbackHeight={600}
        getKey={(i) => `row-${i}`}
        renderRow={(i) => <span>Row {i}</span>}
        onActivate={onActivate}
      />,
    );
    const options = screen.getAllByRole('option');
    expect(options.length).toBeLessThan(40);
    const list = screen.getByRole('listbox', { name: 'Conversations' });
    fireEvent.keyDown(list, { key: 'End' });
    expect(list.getAttribute('aria-activedescendant')).toMatch(/row-4999$/);
    fireEvent.keyDown(list, { key: 'Enter' });
    expect(onActivate).toHaveBeenCalledWith(4999);
  });

  it('computes the window with overscan', () => {
    expect(visibleRange(0, 600, 60, 1000, 5)).toEqual({ first: 0, last: 15 });
    expect(visibleRange(6000, 600, 60, 1000, 5)).toEqual({ first: 95, last: 115 });
    expect(visibleRange(0, 600, 60, 3, 5)).toEqual({ first: 0, last: 3 });
  });
});

function Notifier() {
  const { notify } = useToast();
  return (
    <>
      <button type="button" onClick={() => notify({ title: 'Saved' })}>
        info
      </button>
      <button type="button" onClick={() => notify({ title: 'Could not save', tone: 'error' })}>
        error
      </button>
    </>
  );
}

describe('Toast', () => {
  it('announces information politely and errors assertively', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Notifier />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText('info'));
    fireEvent.click(screen.getByText('error'));
    expect(screen.getByRole('status').textContent).toContain('Saved');
    expect(screen.getByRole('alert').textContent).toContain('Could not save');
    act(() => vi.advanceTimersByTime(7000));
    expect(screen.getByRole('status').textContent).not.toContain('Saved');
    expect(screen.getByRole('alert').textContent).toContain('Could not save');
    vi.useRealTimers();
  });
});

describe('IconButton', () => {
  it('has an accessible name from its label', () => {
    render(<IconButton label="Delete conversation" icon={<svg />} />);
    expect(screen.getByRole('button', { name: 'Delete conversation' })).toBeTruthy();
  });
});

describe('Panel', () => {
  it('is a region named by its title', () => {
    render(
      <Panel title="Backup and import">
        <p>Body</p>
      </Panel>,
    );
    expect(screen.getByRole('region', { name: 'Backup and import' })).toBeTruthy();
  });

  it('keeps a name the caller gives and has none without a title', () => {
    render(
      <>
        <Panel title="Shown title" aria-label="Given name" />
        <Panel>
          <p>Untitled</p>
        </Panel>
      </>,
    );
    expect(screen.getByRole('region', { name: 'Given name' })).toBeTruthy();
    expect(screen.queryAllByRole('region')).toHaveLength(1);
  });
});
