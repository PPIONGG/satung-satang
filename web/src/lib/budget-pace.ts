import type { BudgetStatus } from './api';
import { formatBaht } from './format';

export type PaceState = 'within' | 'ahead' | 'over';

export interface BudgetPace {
  fill: number;
  line: number | null;
  state: PaceState;
}

function shareOfBudget(satang: number, budgetSatang: number): number {
  return Math.min(satang / budgetSatang, 1);
}

function paceStateOf(budgetSatang: number, spentSatang: number, expectedSpentSatang: number | undefined): PaceState {
  if (spentSatang > budgetSatang) return 'over';
  return expectedSpentSatang !== undefined && spentSatang > expectedSpentSatang ? 'ahead' : 'within';
}

export function budgetPace({
  budgetSatang,
  spentSatang,
  expectedSpentSatang,
}: {
  budgetSatang: number;
  spentSatang: number;
  expectedSpentSatang?: number;
}): BudgetPace {
  const state = paceStateOf(budgetSatang, spentSatang, expectedSpentSatang);
  const hasLine = expectedSpentSatang !== undefined;
  if (budgetSatang <= 0) return { fill: spentSatang > 0 ? 1 : 0, line: hasLine ? 0 : null, state };
  return {
    fill: shareOfBudget(spentSatang, budgetSatang),
    line: hasLine ? shareOfBudget(expectedSpentSatang, budgetSatang) : null,
    state,
  };
}

export interface BarNote {
  over: boolean;
  text: string;
}

const OVER_WORD: Record<Exclude<PaceState, 'within'>, string> = {
  ahead: 'เกินเส้น',
  over: 'เกินงบ',
};

export function overWordBesideBar(state: PaceState, note: BarNote | null): string | null {
  if (state === 'within' || note?.over) return null;
  return OVER_WORD[state];
}

type LineStatus = Pick<BudgetStatus, 'overBudgetSatang' | 'expectedSpentSatang' | 'againstExpectedSatang'>;

export function budgetBarNote(status: LineStatus): BarNote | null {
  if (status.overBudgetSatang !== null) return { over: true, text: `เกินงบ ${formatBaht(status.overBudgetSatang)}` };
  if (status.againstExpectedSatang === null || status.expectedSpentSatang === 0) return null;
  if (status.againstExpectedSatang < 0) return { over: true, text: `เกินเส้นไป ${formatBaht(-status.againstExpectedSatang)}` };
  if (status.againstExpectedSatang === 0) return { over: false, text: 'ตรงเส้นพอดี' };
  return { over: false, text: `ต่ำกว่าเส้น ${formatBaht(status.againstExpectedSatang)}` };
}
