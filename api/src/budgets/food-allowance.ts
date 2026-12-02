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

function allowanceOfDay(leftSatang: number, daysLeftWithTheDay: number, dailyAllowanceSatang: number): number {
  return Math.min(divideRoundingHalfAwayFromZero(Math.max(leftSatang, 0), daysLeftWithTheDay), dailyAllowanceSatang);
}

function budgetForDaysLeft(budgetSatang: number, daysLeft: number, cycleDays: number): number {
  return divideRoundingHalfAwayFromZero(budgetSatang * daysLeft, cycleDays);
}

export function foodAllowanceOf({ budgetSatang, cycle, today, spending }: FoodAllowanceInput): FoodAllowance {
  const dates = datesOf(cycle);
  const dailyAllowanceSatang = divideRoundingHalfAwayFromZero(budgetSatang, dates.length);
  let spentBeforeSatang = 0;
  let savedBeforeSatang = 0;
  let remainingDailyAllowanceSatang: number | null = null;

  for (const [index, date] of dates.entries()) {
    if (date > today) break;
    const daysLeftWithTheDay = dates.length - index;
    const leftSatang = budgetSatang - spentBeforeSatang - savedBeforeSatang;
    if (date === today) {
      remainingDailyAllowanceSatang = allowanceOfDay(leftSatang, daysLeftWithTheDay, dailyAllowanceSatang);
      break;
    }
    const spentThatDaySatang = spending.spentOn.get(date) ?? 0;
    const leftAfterTheDaySatang = leftSatang - spentThatDaySatang;
    savedBeforeSatang += Math.max(leftAfterTheDaySatang - budgetForDaysLeft(budgetSatang, daysLeftWithTheDay - 1, dates.length), 0);
    spentBeforeSatang += spentThatDaySatang;
  }

  const savedSatang = Math.min(savedBeforeSatang, Math.max(budgetSatang - spending.spentSatang, 0));
  return { remainingDailyAllowanceSatang, savedSatang, spendableSatang: budgetSatang - spending.spentSatang - savedSatang };
}
