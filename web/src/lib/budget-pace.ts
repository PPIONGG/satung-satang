export type PaceState = 'within' | 'ahead' | 'over';

export interface BudgetPace {
  fill: number;
  line: number;
  state: PaceState;
}

export function budgetPace({
  budgetSatang,
  spentSatang,
  daysPassed,
  daysInCycle,
}: {
  budgetSatang: number;
  spentSatang: number;
  daysPassed: number;
  daysInCycle: number;
}): BudgetPace {
  const spentPastLine = spentSatang * daysInCycle > budgetSatang * daysPassed;
  const state: PaceState = spentSatang > budgetSatang ? 'over' : spentPastLine ? 'ahead' : 'within';
  const fill = budgetSatang > 0 ? Math.min(spentSatang / budgetSatang, 1) : spentSatang > 0 ? 1 : 0;
  return { fill, line: daysPassed / daysInCycle, state };
}
