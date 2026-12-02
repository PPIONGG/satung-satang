import { describe, expect, it } from 'vitest';
import { memberSlotOf } from './member-slot';

const household = [
  { id: 'first-by-username', displayName: 'สมาชิก 1' },
  { id: 'second-by-username', displayName: 'สมาชิก 2' },
];

describe('memberSlotOf', () => {
  it('gives the first member of the household the square and the second the circle', () => {
    expect(memberSlotOf(household, 'first-by-username')).toBe(1);
    expect(memberSlotOf(household, 'second-by-username')).toBe(2);
  });

  it('has no slot for someone outside the household list', () => {
    expect(memberSlotOf(household, 'someone-else')).toBeNull();
  });
});
