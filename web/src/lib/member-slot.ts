import type { ChartColour, OnChartColour } from '@/components/charts/chart-colour';
import type { CycleSummary, HouseholdMember } from './api';

export type MemberSlot = 1 | 2;

export function memberSlotOf(household: readonly HouseholdMember[], memberId: string): MemberSlot | null {
  const index = household.findIndex((member) => member.id === memberId);
  if (index === 0) return 1;
  if (index === 1) return 2;
  return null;
}

export interface MemberColours {
  bar: ChartColour;
  fill: ChartColour;
  onFill: OnChartColour;
}

const COLOURS_BY_SLOT: Record<MemberSlot, MemberColours> = {
  1: { bar: 'member-1', fill: 'member-1', onFill: 'on-member-1' },
  2: { bar: 'member-2-bar', fill: 'member-2', onFill: 'on-member-2' },
};

export function memberColours(slot: MemberSlot | null): MemberColours {
  return COLOURS_BY_SLOT[slot ?? 1];
}

export function householdOf(summary: Pick<CycleSummary, 'expenseByMember'>): HouseholdMember[] {
  return summary.expenseByMember.map((row) => row.member);
}
