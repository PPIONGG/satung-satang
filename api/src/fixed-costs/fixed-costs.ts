import type { PrismaClient, RecurringFrequency } from '@prisma/client';
import { budgetsOfCycle } from '../budgets/budget-history';
import { inSetOrder } from '../categories/categories.controller';
import type { Cycle } from '../cycle';
import { householdMembersSeenBy, type MemberWithSlot } from '../members/household-members';
import { divideRoundingHalfAwayFromZero } from '../money';
import { type Due, memberSummary, recurringEntrySummary } from '../recurring-entries/recurring-entry-store';

type FixedCostsDb = Pick<PrismaClient, 'recurringEntry' | 'member' | 'budget' | 'category' | '$transaction' | '$executeRaw'>;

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

const SLOT_TAKING_THE_SATANG_LEFT_OVER = 1;

function householdBudgetPortionOf(member: MemberWithSlot, budgetSatang: number, memberCount: number): number {
  const leftOverSatang = budgetSatang % memberCount;
  const evenPortionSatang = (budgetSatang - leftOverSatang) / memberCount;
  return member.slot === SLOT_TAKING_THE_SATANG_LEFT_OVER ? evenPortionSatang + leftOverSatang : evenPortionSatang;
}

function overBudgetSatangOf(recurringEntriesSatang: number, budgetSatang: number): number | null {
  return recurringEntriesSatang > budgetSatang ? recurringEntriesSatang - budgetSatang : null;
}

interface RecurringEntryPerCycle {
  shares: readonly { member: { id: string }; perCycleSatang: number }[];
}

function shareOfMemberPerCycle(recurringEntries: readonly RecurringEntryPerCycle[], memberId: string): number {
  return sumOf(recurringEntries.flatMap((recurringEntry) => recurringEntry.shares.filter((share) => share.member.id === memberId).map((share) => share.perCycleSatang)));
}

export async function fixedCostsSeenBy(db: FixedCostsDb, viewerId: string, currentCycle: Cycle) {
  const [members, storedRecurringEntries, budgetValues] = await Promise.all([
    householdMembersSeenBy(db, viewerId),
    db.recurringEntry.findMany({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { ...recurringEntrySummary, stopped: true, createdBy: memberSummary, shares: { select: { memberId: true, amountSatang: true } } },
    }),
    budgetsOfCycle(db, currentCycle),
  ]);
  const categoriesWithBudget = await db.category.findMany({
    where: { id: { in: budgetValues.map((value) => value.categoryId) } },
    orderBy: inSetOrder,
    select: { id: true, name: true },
  });
  const recurringEntries = inPageOrder(storedRecurringEntries).map(({ shares, ...recurringEntry }) => {
    const sharesPerCycle = members.flatMap((member) => {
      const share = shares.find((candidate) => candidate.memberId === member.id);
      return share ? [{ member, amountSatang: share.amountSatang, perCycleSatang: perCycleOf(recurringEntry.frequency, share.amountSatang) }] : [];
    });
    return { ...recurringEntry, perCycleSatang: sumOf(sharesPerCycle.map((share) => share.perCycleSatang)), shares: sharesPerCycle };
  });
  const inUse = recurringEntries.filter((recurringEntry) => !recurringEntry.stopped);

  const budgets = categoriesWithBudget.map((category) => {
    const valuesOfCategory = budgetValues.filter((value) => value.categoryId === category.id);
    const partOfBudget = inUse.filter((recurringEntry) => recurringEntry.category.id === category.id);
    const householdValue = valuesOfCategory.find((value) => value.scope === 'HOUSEHOLD');
    if (householdValue) {
      return {
        category,
        scope: 'HOUSEHOLD' as const,
        budgetSatang: householdValue.amountSatang,
        recurringEntriesOverBudgetSatang: overBudgetSatangOf(sumOf(partOfBudget.map((recurringEntry) => recurringEntry.perCycleSatang)), householdValue.amountSatang),
        members: members.map((member) => ({
          member,
          budgetSatang: householdBudgetPortionOf(member, householdValue.amountSatang, members.length),
          recurringEntriesOverBudgetSatang: null,
        })),
        recurringEntries: partOfBudget,
      };
    }
    const memberBudgets = members.flatMap((member) => {
      const value = valuesOfCategory.find((candidate) => candidate.memberId === member.id);
      if (!value) return [];
      const recurringEntriesOverBudgetSatang = overBudgetSatangOf(shareOfMemberPerCycle(partOfBudget, member.id), value.amountSatang);
      return [{ member, budgetSatang: value.amountSatang, recurringEntriesOverBudgetSatang }];
    });
    return {
      category,
      scope: 'PERSONAL' as const,
      budgetSatang: sumOf(memberBudgets.map((memberBudget) => memberBudget.budgetSatang)),
      recurringEntriesOverBudgetSatang: null,
      members: memberBudgets,
      recurringEntries: partOfBudget,
    };
  });

  const idsOfCategoriesWithBudget = new Set(categoriesWithBudget.map((category) => category.id));
  const countedOnTheirOwn = inUse.filter((recurringEntry) => !idsOfCategoriesWithBudget.has(recurringEntry.category.id));
  const inBudgetsOfOtherMembersOnly = (memberId: string) =>
    budgets.filter((budget) => !budget.members.some((memberBudget) => memberBudget.member.id === memberId)).flatMap((budget) => budget.recurringEntries);
  const memberCosts = members.map((member) => ({
    member,
    fixedCostsSatang:
      shareOfMemberPerCycle(countedOnTheirOwn, member.id) +
      shareOfMemberPerCycle(inBudgetsOfOtherMembersOnly(member.id), member.id) +
      sumOf(budgets.flatMap((budget) => budget.members.filter((memberBudget) => memberBudget.member.id === member.id).map((memberBudget) => memberBudget.budgetSatang))),
  }));
  return {
    household: { fixedCostsSatang: sumOf(memberCosts.map((costs) => costs.fixedCostsSatang)) },
    members: memberCosts,
    budgets,
    recurringEntries: recurringEntries.filter((recurringEntry) => recurringEntry.stopped || countedOnTheirOwn.includes(recurringEntry)),
  };
}
