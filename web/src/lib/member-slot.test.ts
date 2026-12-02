import { describe, expect, it } from 'vitest';
import { memberColours, memberSlotOf } from './member-slot';

const householdSeenBySecond = [
  { id: 'second-by-username', displayName: 'สมาชิก 2', slot: 2 as const },
  { id: 'first-by-username', displayName: 'สมาชิก 1', slot: 1 as const },
];

describe('memberSlotOf', () => {
  it('takes the slot the household gives each member, whatever order the members are listed in', () => {
    expect(memberSlotOf(householdSeenBySecond, 'first-by-username')).toBe(1);
    expect(memberSlotOf(householdSeenBySecond, 'second-by-username')).toBe(2);
  });

  it('has no slot for someone outside the household list', () => {
    expect(memberSlotOf(householdSeenBySecond, 'someone-else')).toBeNull();
  });
});

describe('memberColours', () => {
  it('gives the second member the darker bar colour, and anyone without a slot the first member colours', () => {
    expect(memberColours(2)).toEqual({ bar: 'member-2-bar', fill: 'member-2', onFill: 'on-member-2' });
    expect(memberColours(null)).toEqual(memberColours(1));
  });
});
