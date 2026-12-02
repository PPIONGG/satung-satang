export type PaceState = 'within' | 'ahead' | 'over';

export interface BudgetPace {
  fill: number;
  line: number;
  state: PaceState;
}

function shareOfBudget(satang: number, budgetSatang: number): number {
  return Math.min(satang / budgetSatang, 1);
}

export function budgetPace({
  budgetSatang,
  spentSatang,
  expectedSpentSatang,
}: {
  budgetSatang: number;
  spentSatang: number;
  expectedSpentSatang: number;
}): BudgetPace {
  const state: PaceState = spentSatang > budgetSatang ? 'over' : spentSatang > expectedSpentSatang ? 'ahead' : 'within';
  if (budgetSatang <= 0) return { fill: spentSatang > 0 ? 1 : 0, line: 0, state };
  return { fill: shareOfBudget(spentSatang, budgetSatang), line: shareOfBudget(expectedSpentSatang, budgetSatang), state };
}
