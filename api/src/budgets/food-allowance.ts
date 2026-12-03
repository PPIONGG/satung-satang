import { type Cycle, datesOf } from '../cycle';
import { divideRoundingHalfAwayFromZero } from '../money';
import { budgetForDays } from './food-breakdown';
import type { Spending } from './spending';

export interface DailyFood {
  date: string;
  spentSatang: number | null;
  remainingDailyAllowanceSatang: number | null;
  againstRemainingDailyAllowanceSatang: number | null;
  savedSatang: number | null;
  refilledSatang: number | null;
}

export interface FoodAllowance {
  dailyAllowanceSatang: number;
  remainingDailyAllowanceSatang: number | null;
  savedSatang: number;
  savedDeductedSatang: number;
  spendableSatang: number;
  dailyFood: DailyFood[];
}

export interface FoodAllowanceInput {
  budgetSatang: number;
  cycle: Cycle;
  today: string;
  spending: Spending;
}

function withoutAllowance(date: string, spentSatang: number | null): DailyFood {
  return { date, spentSatang, remainingDailyAllowanceSatang: null, againstRemainingDailyAllowanceSatang: null, savedSatang: null, refilledSatang: null };
}

function allowanceOfDay(leftSatang: number, daysLeftWithTheDay: number, dailyAllowanceSatang: number): number {
  return Math.min(divideRoundingHalfAwayFromZero(Math.max(leftSatang, 0), daysLeftWithTheDay), dailyAllowanceSatang);
}

export function dailyFoodWithoutBudget(cycle: Cycle, today: string, spending: Spending): DailyFood[] {
  return datesOf(cycle).map((date) => withoutAllowance(date, date > today ? null : (spending.spentOn.get(date) ?? 0)));
}

export function foodAllowanceOf({ budgetSatang, cycle, today, spending }: FoodAllowanceInput): FoodAllowance {
  const dates = datesOf(cycle);
  const dailyAllowanceSatang = divideRoundingHalfAwayFromZero(budgetSatang, dates.length);
  let spentBeforeSatang = 0;
  let savedBeforeSatang = 0;
  let remainingDailyAllowanceSatang: number | null = null;

  const dailyFood = dates.map((date, index): DailyFood => {
    if (date > today) return withoutAllowance(date, null);
    const daysLeftWithTheDay = dates.length - index;
    const leftSatang = budgetSatang - spentBeforeSatang - savedBeforeSatang;
    const allowanceOfTheDaySatang = allowanceOfDay(leftSatang, daysLeftWithTheDay, dailyAllowanceSatang);
    const spentSatang = spending.spentOn.get(date) ?? 0;
    const spentAndAllowance = {
      date,
      spentSatang,
      remainingDailyAllowanceSatang: allowanceOfTheDaySatang,
      againstRemainingDailyAllowanceSatang: allowanceOfTheDaySatang - spentSatang,
    };
    if (date === today) {
      remainingDailyAllowanceSatang = allowanceOfTheDaySatang;
      return { ...spentAndAllowance, savedSatang: null, refilledSatang: null };
    }
    const behindBeforeSatang = budgetForDays(budgetSatang, daysLeftWithTheDay, dates.length) - leftSatang;
    const aheadAfterSatang = leftSatang - spentSatang - budgetForDays(budgetSatang, daysLeftWithTheDay - 1, dates.length);
    const savedSatang = Math.max(aheadAfterSatang, 0);
    const behindAfterSatang = Math.max(-aheadAfterSatang, 0);
    savedBeforeSatang += savedSatang;
    spentBeforeSatang += spentSatang;
    return { ...spentAndAllowance, savedSatang, refilledSatang: Math.max(behindBeforeSatang - behindAfterSatang, 0) };
  });

  const savedSatang = Math.min(savedBeforeSatang, Math.max(budgetSatang - spending.spentSatang, 0));
  return {
    dailyAllowanceSatang,
    remainingDailyAllowanceSatang,
    savedSatang,
    savedDeductedSatang: savedBeforeSatang - savedSatang,
    spendableSatang: budgetSatang - spending.spentSatang - savedSatang,
    dailyFood,
  };
}
