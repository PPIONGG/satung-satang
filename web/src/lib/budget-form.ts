import type { CategoryChoice } from './api';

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
