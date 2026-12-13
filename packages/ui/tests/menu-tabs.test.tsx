import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Menu, Tabs, type MenuItem } from '../src/index';

function MenuHarness({ items }: { items: MenuItem[] }) {
  return (
    <Menu
      label="Actions"
      items={items}
      renderTrigger={(props) => (
        <button type="button" {...props}>
          Actions
        </button>
      )}
    />
  );
}

describe('Menu', () => {
  const make = () => {
    const calls: string[] = [];
    const items: MenuItem[] = [
      { id: 'copy', label: 'Copy', onSelect: () => calls.push('copy') },
      { id: 'export', label: 'Export', onSelect: () => calls.push('export') },
      { id: 'off', label: 'Archive', onSelect: () => calls.push('off'), disabled: true },
      { id: 'delete', label: 'Delete', onSelect: () => calls.push('delete'), danger: true },
    ];
    return { calls, items };
  };

  it('opens from the keyboard and moves with arrows, skipping disabled items', () => {
    const { calls, items } = make();
    render(<MenuHarness items={items} />);
    const trigger = screen.getByRole('button', { name: 'Actions' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const menu = screen.getByRole('menu');
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Copy' }));
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Delete' }));
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Copy' }));
    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Delete' }));
    fireEvent.keyDown(menu, { key: 'e' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Export' }));
    fireEvent.click(document.activeElement!);
    expect(calls).toEqual(['export']);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes on Escape and returns focus', () => {
    const { items } = make();
    render(<MenuHarness items={items} />);
    const trigger = screen.getByRole('button', { name: 'Actions' });
    fireEvent.keyDown(trigger, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Delete' }));
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps checkbox menus open while toggling', () => {
    const onSelect = vi.fn();
    render(<MenuHarness items={[{ id: 'p', label: 'Project A', checked: false, onSelect }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
    const item = screen.getByRole('menuitemcheckbox', { name: 'Project A' });
    expect(item.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(item);
    expect(onSelect).toHaveBeenCalled();
    expect(screen.getByRole('menu')).toBeTruthy();
  });
});

function TabsHarness() {
  const [tab, setTab] = useState('overview');
  return (
    <Tabs
      label="Project sections"
      value={tab}
      onChange={setTab}
      tabs={[
        { id: 'overview', label: 'Overview' },
        { id: 'knowledge', label: 'Knowledge', meta: 3 },
        { id: 'memory', label: 'Memory' },
      ]}
    >
      <p>Panel {tab}</p>
    </Tabs>
  );
}

describe('Tabs', () => {
  it('uses roving tabindex and arrow keys', () => {
    render(<TabsHarness />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    tabs[0]!.focus();
    fireEvent.keyDown(tabs[0]!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: /Knowledge/ }));
    expect(screen.getByRole('tab', { name: /Knowledge/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel').textContent).toBe('Panel knowledge');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    expect(screen.getByRole('tabpanel').textContent).toBe('Panel memory');
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(screen.getByRole('tab', { name: 'Overview' }).id);
  });
});
