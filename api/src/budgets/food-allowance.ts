import { type Cycle, datesOf } from '../cycle';
import { divideRoundingHalfAwayFromZero } from '../money';
import type { FoodSpending } from './food-breakdown';

export interface FoodAllowance {
  remainingDailyAllowanceSatang: number | null;
  savedSatang: number;
  spendableSatang: number;
}

export interface FoodAllowanceInput {
  budgetSatang: number;
  cycle: Cycle;
  today: string;
  spending: Pick<FoodSpending, 'spentSatang' | 'spentOn'>;
}

function allowanceOfDay(leftSatang: number, daysLeftWithTheDay: number): number {
  return divideRoundingHalfAwayFromZero(Math.max(leftSatang, 0), daysLeftWithTheDay);
}

export function foodAllowanceOf({ budgetSatang, cycle, today, spending }: FoodAllowanceInput): FoodAllowance {
  const dates = datesOf(cycle);
  let spentBeforeSatang = 0;
  let savedBeforeSatang = 0;
  let remainingDailyAllowanceSatang: number | null = null;

  for (const [index, date] of dates.entries()) {
    if (date > today) break;
    const allowanceSatang = allowanceOfDay(budgetSatang - spentBeforeSatang - savedBeforeSatang, dates.length - index);
    if (date === today) {
      remainingDailyAllowanceSatang = allowanceSatang;
      break;
    }
    const spentThatDaySatang = spending.spentOn.get(date) ?? 0;
    savedBeforeSatang += Math.max(allowanceSatang - spentThatDaySatang, 0);
    spentBeforeSatang += spentThatDaySatang;
  }

  const savedSatang = Math.min(savedBeforeSatang, Math.max(budgetSatang - spending.spentSatang, 0));
  return { remainingDailyAllowanceSatang, savedSatang, spendableSatang: budgetSatang - spending.spentSatang - savedSatang };
}
