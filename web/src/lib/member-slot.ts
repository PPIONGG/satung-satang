import type { ChartColour, OnChartColour } from '@/components/charts/chart-colour';
import type { CycleSummary, MemberSlot, MemberWithSlot } from './api';

export type { MemberSlot } from './api';

export function memberSlotOf(household: readonly MemberWithSlot[], memberId: string): MemberSlot | null {
  return household.find((member) => member.id === memberId)?.slot ?? null;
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

export function householdOf(summary: Pick<CycleSummary, 'expenseByMember'>): MemberWithSlot[] {
  return summary.expenseByMember.map((row) => row.member);
}
