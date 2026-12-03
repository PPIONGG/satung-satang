import { type Cycle, daysElapsed, isWithin } from '../cycle';
import { divideRoundingHalfAwayFromZero } from '../money';
import type { Spending } from './spending';

export interface DailyAllowanceStatus {
  dailyAllowanceSatang: number | null;
  remainingDailyAllowanceSatang: number | null;
  expectedSpentSatang: number | null;
  againstExpectedSatang: number | null;
}

function budgetForDays(budgetSatang: number, days: number, daysInCycle: number): number {
  return divideRoundingHalfAwayFromZero(budgetSatang * days, daysInCycle);
}

export const NO_DAILY_ALLOWANCE: DailyAllowanceStatus = {
  dailyAllowanceSatang: null,
  remainingDailyAllowanceSatang: null,
  expectedSpentSatang: null,
  againstExpectedSatang: null,
};

export type DailyAllowanceRule = 'FOOD' | 'OTHER_CATEGORY';

export interface DailyAllowanceInput {
  rule: DailyAllowanceRule;
  budgetSatang: number;
  spending: Spending;
  cycle: Cycle;
  today: string;
}

function otherCategoryRemainingDailyAllowance({ budgetSatang, spending, cycle, today }: DailyAllowanceInput): number | null {
  if (!isWithin(cycle, today)) return null;
  let spentBeforeTodaySatang = 0;
  for (const [date, spentSatang] of spending.spentOn) if (date < today) spentBeforeTodaySatang += spentSatang;
  const daysLeftWithToday = cycle.days - daysElapsed(cycle, today) + 1;
  return divideRoundingHalfAwayFromZero(Math.max(budgetSatang - spentBeforeTodaySatang, 0), daysLeftWithToday);
}

export function dailyAllowanceStatusOf(input: DailyAllowanceInput): DailyAllowanceStatus {
  const { budgetSatang, spending, cycle, today } = input;
  const expectedSpentSatang = budgetForDays(budgetSatang, daysElapsed(cycle, today), cycle.days);
  return {
    dailyAllowanceSatang: divideRoundingHalfAwayFromZero(budgetSatang, cycle.days),
    remainingDailyAllowanceSatang: input.rule === 'FOOD' ? null : otherCategoryRemainingDailyAllowance(input),
    expectedSpentSatang,
    againstExpectedSatang: expectedSpentSatang - spending.spentSatang,
  };
}
