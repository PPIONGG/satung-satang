import type { PrismaClient } from '@prisma/client';
import { householdMembersSeenBy } from '../members/household-members';
import { memberSummary, recurringEntrySummary } from '../recurring-entries/recurring-entry-store';

type FixedCostsDb = Pick<PrismaClient, 'recurringEntry' | 'member'>;

function sumOf(amounts: readonly number[]): number {
  return amounts.reduce((sum, amount) => sum + amount, 0);
}

export async function fixedCostsSeenBy(db: FixedCostsDb, viewerId: string) {
  const [members, storedRecurringEntries] = await Promise.all([
    householdMembersSeenBy(db, viewerId),
    db.recurringEntry.findMany({
      orderBy: [{ stopped: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      select: { ...recurringEntrySummary, stopped: true, createdBy: memberSummary, shares: { select: { memberId: true, amountSatang: true } } },
    }),
  ]);
  const recurringEntries = storedRecurringEntries.map(({ shares, ...recurringEntry }) => ({
    ...recurringEntry,
    shares: members.flatMap((member) => {
      const share = shares.find((candidate) => candidate.memberId === member.id);
      return share ? [{ member, amountSatang: share.amountSatang }] : [];
    }),
  }));
  const memberCosts = members.map((member) => ({
    member,
    fixedCostsSatang: sumOf(
      recurringEntries
        .filter((recurringEntry) => !recurringEntry.stopped)
        .flatMap((recurringEntry) => recurringEntry.shares.filter((share) => share.member.id === member.id).map((share) => share.amountSatang)),
    ),
  }));
  return {
    household: { fixedCostsSatang: sumOf(memberCosts.map((costs) => costs.fixedCostsSatang)) },
    members: memberCosts,
    recurringEntries,
  };
}
