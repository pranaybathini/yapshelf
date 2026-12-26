import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ModelSettings } from '../src/components/ModelSettings';
import { modelEnabled, modelKey } from '../src/data/local-model';

afterEach(() => vi.unstubAllGlobals());

it('checks only on opt-in and lets the user retry a blocked model', async () => {
  const availability = vi.fn().mockRejectedValueOnce(new Error('Disabled')).mockResolvedValue('available');
  vi.stubGlobal('LanguageModel', { availability });
  render(<ModelSettings />);
  const box = screen.getByRole('checkbox') as HTMLInputElement;
  expect(availability).not.toHaveBeenCalled();
  fireEvent.click(box);
  expect(box.disabled).toBe(true);
  await screen.findByText(/No on-device model is available/);
  expect(box.checked).toBe(false);
  expect(modelEnabled()).toBe(false);
  fireEvent.click(box);
  await waitFor(() => expect(box.checked).toBe(true));
  expect(modelEnabled()).toBe(true);
  expect(availability).toHaveBeenCalledTimes(2);
});

it('can opt out without probing the browser, even after a previously enabled model disappears', () => {
  localStorage.setItem(modelKey, 'yes');
  const availability = vi.fn();
  vi.stubGlobal('LanguageModel', { availability });
  render(<ModelSettings />);
  fireEvent.click(screen.getByRole('checkbox'));
  expect(modelEnabled()).toBe(false);
  expect(availability).not.toHaveBeenCalled();
});
