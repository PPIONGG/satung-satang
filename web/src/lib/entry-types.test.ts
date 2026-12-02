import { describe, expect, it } from 'vitest';
import { entryKindLabel } from './entry-types';

describe('entryKindLabel', () => {
  it('names the entry type and its category', () => {
    expect(entryKindLabel({ type: 'EXPENSE', category: { id: 'food', name: 'อาหารและเครื่องดื่ม' } })).toBe(
      'รายจ่าย · อาหารและเครื่องดื่ม',
    );
  });

  it('names only the type when the entry has no category', () => {
    expect(entryKindLabel({ type: 'LOAN_OUT', category: null })).toBe('ให้ยืม');
  });
});
