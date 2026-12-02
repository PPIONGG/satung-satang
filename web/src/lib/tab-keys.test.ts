import { describe, expect, it } from 'vitest';
import { tabAfterKey } from './tab-keys';

describe('tabAfterKey', () => {
  it('moves right and left by one tab', () => {
    expect(tabAfterKey(0, 'ArrowRight', 2)).toBe(1);
    expect(tabAfterKey(1, 'ArrowLeft', 2)).toBe(0);
  });

  it('wraps from the last tab to the first and from the first to the last', () => {
    expect(tabAfterKey(1, 'ArrowRight', 2)).toBe(0);
    expect(tabAfterKey(0, 'ArrowLeft', 2)).toBe(1);
  });

  it('ignores keys that do not move between tabs', () => {
    expect(tabAfterKey(0, 'Enter', 2)).toBeNull();
  });
});
