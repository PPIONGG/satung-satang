import type { PrismaClient } from '@prisma/client';
import { inSetOrder } from '../categories/categories.controller';
import { isFoodAndDrinks } from '../categories/default-categories';
import type { Cycle } from '../cycle';
import { householdMembersSeenBy, type MemberWithSlot } from '../members/household-members';
import { datesWithin } from '../requested-cycle';
import { budgetsOfCycle } from './budget-history';
import { dailyAllowanceStatusOf, NO_DAILY_ALLOWANCE } from './daily-allowance';
import { type Spending, spendingOf } from './spending';

type CategoryBudgetDb = Pick<PrismaClient, 'budget' | 'category' | 'entry' | '$transaction' | '$executeRaw'>;

function budgetStatus(budgetSatang: number, spentSatang: number) {
  const overBudget = spentSatang > budgetSatang;
  return {
    budgetSatang,
    spentSatang,
    remainingSatang: budgetSatang - spentSatang,
    overBudget,
    overBudgetSatang: overBudget ? spentSatang - budgetSatang : null,
  };
}

export async function categoryBudgetsOfCycle(db: CategoryBudgetDb, cycle: Cycle, today: string, members: readonly MemberWithSlot[]) {
  const values = await budgetsOfCycle(db, cycle);
  const categoryIds = [...new Set(values.map((value) => value.categoryId))];
  const [categories, expenses] = await Promise.all([
    db.category.findMany({ where: { id: { in: categoryIds } }, orderBy: inSetOrder, select: { id: true, name: true, hidden: true, key: true } }),
    db.entry.findMany({
      where: { categoryId: { in: categoryIds }, date: datesWithin(cycle) },
      select: { categoryId: true, date: true, totalSatang: true, shares: { select: { memberId: true, amountSatang: true } } },
    }),
  ]);

  type Expense = (typeof expenses)[number];
  const spendingIn = (categoryId: string, amountOf: (expense: Expense) => number) =>
    spendingOf(
      expenses.filter((expense) => expense.categoryId === categoryId),
      amountOf,
    );
  const shareOf = (memberId: string) => (expense: Expense) => expense.shares.find((share) => share.memberId === memberId)?.amountSatang ?? 0;

  return categories.map(({ key, ...category }) => {
    const ofCategory = values.filter((value) => value.categoryId === category.id);
    const food = isFoodAndDrinks({ key });
    const dailyAllowanceEnabled = ofCategory.some((value) => value.dailyAllowanceEnabled);
    const statusOf = (budgetSatang: number, spending: Spending) => ({
      ...budgetStatus(budgetSatang, spending.spentSatang),
      ...(dailyAllowanceEnabled
        ? dailyAllowanceStatusOf({ rule: food ? 'FOOD' : 'OTHER_CATEGORY', budgetSatang, spending, cycle, today })
        : NO_DAILY_ALLOWANCE),
    });
    const common = { category: { ...category, system: food }, dailyAllowanceEnabled };
    const householdValue = ofCategory.find((value) => value.scope === 'HOUSEHOLD');
    if (householdValue) {
      return {
        ...common,
        scope: 'HOUSEHOLD' as const,
        household: statusOf(householdValue.amountSatang, spendingIn(category.id, (expense) => expense.totalSatang)),
      };
    }
    return {
      ...common,
      scope: 'PERSONAL' as const,
      members: members.flatMap((member) => {
        const value = ofCategory.find((candidate) => candidate.memberId === member.id);
        return value ? [{ member, ...statusOf(value.amountSatang, spendingIn(category.id, shareOf(member.id))) }] : [];
      }),
    };
  });
}

export type CategoryBudget = Awaited<ReturnType<typeof categoryBudgetsOfCycle>>[number];

function overBudgetSatangOf(budget: CategoryBudget): number {
  if (budget.scope === 'HOUSEHOLD') return budget.household.overBudgetSatang ?? 0;
  return budget.members.reduce((overSatang, member) => overSatang + (member.overBudgetSatang ?? 0), 0);
}

export async function overBudgetCategoriesOfCycle(db: CategoryBudgetDb & Pick<PrismaClient, 'member'>, viewerId: string, cycle: Cycle, today: string) {
  const budgets = await categoryBudgetsOfCycle(db, cycle, today, await householdMembersSeenBy(db, viewerId));
  return budgets.flatMap((budget) => {
    if (budget.category.system) return [];
    const overBudgetSatang = overBudgetSatangOf(budget);
    return overBudgetSatang > 0 ? [{ category: { id: budget.category.id, name: budget.category.name }, overBudgetSatang }] : [];
  });
}
