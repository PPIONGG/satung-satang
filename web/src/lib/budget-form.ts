import type { BudgetScope, CategoryChoice } from './api';

export function categoriesToBudget(
  categories: readonly CategoryChoice[],
  budgets: readonly { category: { id: string } }[],
): CategoryChoice[] {
  const budgeted = new Set(budgets.map((budget) => budget.category.id));
  return categories.filter((category) => !category.requiresMealKind && !budgeted.has(category.id));
}

export function budgetMembersOf(amountsByMember: Record<string, string>): { memberId: string; amount: string }[] {
  return Object.entries(amountsByMember).flatMap(([memberId, text]) => {
    const amount = text.trim();
    return amount === '' ? [] : [{ memberId, amount }];
  });
}

export type BudgetRequest = { dailyAllowanceEnabled: boolean } & (
  | { scope: 'PERSONAL'; members: { memberId: string; amount: string }[] }
  | { scope: 'HOUSEHOLD'; amount: string }
);

export function budgetRequestOf(form: {
  scope: BudgetScope;
  memberAmounts: Record<string, string>;
  householdAmount: string;
  dailyAllowanceEnabled: boolean;
}): BudgetRequest | null {
  const { dailyAllowanceEnabled } = form;
  if (form.scope === 'HOUSEHOLD') {
    const amount = form.householdAmount.trim();
    return amount === '' ? null : { scope: 'HOUSEHOLD', amount, dailyAllowanceEnabled };
  }
  const members = budgetMembersOf(form.memberAmounts);
  return members.length === 0 ? null : { scope: 'PERSONAL', members, dailyAllowanceEnabled };
}
