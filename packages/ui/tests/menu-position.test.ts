import { describe, expect, it } from 'vitest';
import { menuPosition } from '../src/position';

describe('menu placement', () => {
  const size = { width: 220, height: 160 };

  it('aligns the right edge and flips above a low trigger', () => {
    expect(menuPosition(new DOMRect(300, 400, 40, 32), 'bottom-end', size, 380, 480))
      .toEqual({ left: 120, top: 234 });
  });

  it('keeps both edges inside a narrow viewport', () => {
    expect(menuPosition(new DOMRect(285, 30, 30, 30), 'bottom-start', size, 320, 480))
      .toEqual({ left: 92, top: 66 });
    expect(menuPosition(new DOMRect(5, 30, 30, 30), 'bottom-end', size, 320, 480))
      .toEqual({ left: 8, top: 66 });
  });
});
