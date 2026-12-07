import type { PrismaClient, RecurringFrequency } from '@prisma/client';
import { householdMembersSeenBy } from '../members/household-members';
import { divideRoundingHalfAwayFromZero } from '../money';
import { type Due, memberSummary, recurringEntrySummary } from '../recurring-entries/recurring-entry-store';

type FixedCostsDb = Pick<PrismaClient, 'recurringEntry' | 'member'>;

function perCycleOf(frequency: RecurringFrequency, amountSatang: number): number {
  return frequency === 'YEARLY' ? divideRoundingHalfAwayFromZero(amountSatang, MONTHS_PER_YEAR) : amountSatang;
}

const EVERY_MONTH = 0;
const MONTHS_PER_YEAR = 12;
const SORT_KEYS_PER_MONTH = 100;
const SORT_KEY_WITHOUT_DUE_DAY = (MONTHS_PER_YEAR + 1) * SORT_KEYS_PER_MONTH;

function dueSortKeyOf(due: Due): number {
  if (due.dueDay === null) return SORT_KEY_WITHOUT_DUE_DAY;
  return (due.dueMonth ?? EVERY_MONTH) * SORT_KEYS_PER_MONTH + due.dueDay;
}

function inPageOrder<T extends Due & { stopped: boolean }>(recurringEntries: readonly T[]): T[] {
  return [...recurringEntries].sort((a, b) => Number(a.stopped) - Number(b.stopped) || dueSortKeyOf(a) - dueSortKeyOf(b));
}

function sumOf(amounts: readonly number[]): number {
  return amounts.reduce((sum, amount) => sum + amount, 0);
}

export async function fixedCostsSeenBy(db: FixedCostsDb, viewerId: string) {
  const [members, storedRecurringEntries] = await Promise.all([
    householdMembersSeenBy(db, viewerId),
    db.recurringEntry.findMany({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { ...recurringEntrySummary, stopped: true, createdBy: memberSummary, shares: { select: { memberId: true, amountSatang: true } } },
    }),
  ]);
  const recurringEntries = inPageOrder(storedRecurringEntries).map(({ shares, ...recurringEntry }) => {
    const sharesPerCycle = members.flatMap((member) => {
      const share = shares.find((candidate) => candidate.memberId === member.id);
      return share ? [{ member, amountSatang: share.amountSatang, perCycleSatang: perCycleOf(recurringEntry.frequency, share.amountSatang) }] : [];
    });
    return { ...recurringEntry, perCycleSatang: sumOf(sharesPerCycle.map((share) => share.perCycleSatang)), shares: sharesPerCycle };
  });
  const memberCosts = members.map((member) => ({
    member,
    fixedCostsSatang: sumOf(
      recurringEntries
        .filter((recurringEntry) => !recurringEntry.stopped)
        .flatMap((recurringEntry) => recurringEntry.shares.filter((share) => share.member.id === member.id).map((share) => share.perCycleSatang)),
    ),
  }));
  return {
    household: { fixedCostsSatang: sumOf(memberCosts.map((costs) => costs.fixedCostsSatang)) },
    members: memberCosts,
    recurringEntries,
  };
}
