import type { HouseholdMember } from './api';

export type MemberSlot = 1 | 2;

export function memberSlotOf(household: readonly HouseholdMember[], memberId: string): MemberSlot | null {
  const index = household.findIndex((member) => member.id === memberId);
  if (index === 0) return 1;
  if (index === 1) return 2;
  return null;
}
