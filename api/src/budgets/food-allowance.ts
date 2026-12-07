import { type Cycle, datesOf } from '../cycle';
import { divideRoundingHalfAwayFromZero } from '../money';
import type { Spending } from './spending';

export interface DailyFood {
  date: string;
  spentSatang: number | null;
  againstDailyAllowanceSatang: number | null;
}

export interface DailyFoodThatEnded {
  date: string;
  spentSatang: number;
  againstDailyAllowanceSatang: number;
}

export interface FoodAllowance {
  dailyAllowanceSatang: number;
  savedSatang: number;
  dailyFood: DailyFood[];
}

export interface FoodAllowanceInput {
  budgetSatang: number;
  cycle: Cycle;
  today: string;
  spending: Spending;
}

function spentOn(date: string, today: string, spending: Spending): number | null {
  return date > today ? null : (spending.spentOn.get(date) ?? 0);
}

function withoutResult(date: string, spentSatang: number | null): DailyFood {
  return { date, spentSatang, againstDailyAllowanceSatang: null };
}

export function dailyFoodWithoutBudget(cycle: Cycle, today: string, spending: Spending): DailyFood[] {
  return datesOf(cycle).map((date) => withoutResult(date, spentOn(date, today, spending)));
}

export function foodAllowanceOf({ budgetSatang, cycle, today, spending }: FoodAllowanceInput): FoodAllowance {
  const dates = datesOf(cycle);
  const dailyAllowanceSatang = divideRoundingHalfAwayFromZero(budgetSatang, dates.length);
  const lastDayAllowanceSatang = budgetSatang - dailyAllowanceSatang * (dates.length - 1);
  let savedSatang = 0;

  const dailyFood = dates.map((date, index): DailyFood => {
    const spentSatang = spentOn(date, today, spending);
    if (spentSatang === null || date === today) return withoutResult(date, spentSatang);
    const allowanceOfTheDaySatang = index === dates.length - 1 ? lastDayAllowanceSatang : dailyAllowanceSatang;
    const againstDailyAllowanceSatang = allowanceOfTheDaySatang - spentSatang;
    savedSatang += againstDailyAllowanceSatang;
    return { date, spentSatang, againstDailyAllowanceSatang };
  });

  return { dailyAllowanceSatang, savedSatang, dailyFood };
}

function thatEnded(day: DailyFood | null): DailyFoodThatEnded | null {
  if (day === null || day.spentSatang === null || day.againstDailyAllowanceSatang === null) return null;
  return { date: day.date, spentSatang: day.spentSatang, againstDailyAllowanceSatang: day.againstDailyAllowanceSatang };
}

export function lastDayOf(input: FoodAllowanceInput): DailyFood {
  const { dailyFood } = foodAllowanceOf(input);
  return dailyFood[dailyFood.length - 1];
}

export function yesterdayOf(dailyFood: readonly DailyFood[], today: string, lastDayOfPreviousCycle: DailyFood | null): DailyFoodThatEnded | null {
  const todayIndex = dailyFood.findIndex((day) => day.date === today);
  if (todayIndex === -1) return null;
  return thatEnded(todayIndex === 0 ? lastDayOfPreviousCycle : dailyFood[todayIndex - 1]);
}
