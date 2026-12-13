import 'fake-indexeddb/auto';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
  history.replaceState(null, '', '#/');
  localStorage.clear();
  delete document.documentElement.dataset.ysTheme;
});
