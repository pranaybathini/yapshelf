import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Markdown } from '../src/index';

const LIST = '- [x] Sow **beans**\n- [ ] Water\n  - [ ] Mend the hose\n\nDone.';

it('ticks a to-do when the page can keep it, and says which one it is', () => {
  const onTask = vi.fn();
  render(<Markdown source={LIST} onTask={onTask} />);
  expect(screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))).toEqual(['Sow beans', 'Water', 'Mend the hose']);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Mend the hose' }));
  expect(onTask).toHaveBeenLastCalledWith(2, true);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Sow beans' }));
  expect(onTask).toHaveBeenLastCalledWith(0, false);
});

it('only shows the to-dos of a chat', () => {
  render(<Markdown source={LIST} />);
  for (const box of screen.getAllByRole<HTMLInputElement>('checkbox')) expect(box.disabled).toBe(true);
});
