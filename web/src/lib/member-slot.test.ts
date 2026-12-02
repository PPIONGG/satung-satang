import { describe, expect, it } from 'vitest';
import { memberColours, memberSlotOf } from './member-slot';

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

describe('memberColours', () => {
  it('gives the second member the darker bar colour, and anyone without a slot the first member colours', () => {
    expect(memberColours(2)).toEqual({ bar: 'member-2-bar', fill: 'member-2', onFill: 'on-member-2' });
    expect(memberColours(null)).toEqual(memberColours(1));
  });
});
