import type { MealKind } from '@prisma/client';
import { type Cycle, datesOf } from '../cycle';
import { divideRoundingHalfAwayFromZero } from '../money';
import { calendarDateOf } from '../thai-time';

export interface FoodSpendingEntry {
  date: Date;
  mealKind: MealKind | null;
  shares: { memberId: string; amountSatang: number }[];
}

export interface FoodSpending {
  spentSatang: number;
  spentTodaySatang: number;
}

function shareOf(entry: FoodSpendingEntry, memberId: string): number {
  return entry.shares.find((share) => share.memberId === memberId)?.amountSatang ?? 0;
}

export function foodSpendingOf(entries: FoodSpendingEntry[], memberId: string, today: Date): FoodSpending {
  let spentSatang = 0;
  let spentTodaySatang = 0;
  for (const entry of entries) {
    const shareSatang = shareOf(entry, memberId);
    spentSatang += shareSatang;
    if (entry.date.getTime() === today.getTime()) spentTodaySatang += shareSatang;
  }
  return { spentSatang, spentTodaySatang };
}

export function foodBreakdownOf(entries: FoodSpendingEntry[], memberId: string) {
  const byMealKind = { mainMealSatang: 0, snackAndDrinkSatang: 0, unspecifiedSatang: 0 };
  const bySharing = { sharedMealSatang: 0, soloMealSatang: 0 };
  for (const entry of entries) {
    const shareSatang = shareOf(entry, memberId);
    if (entry.mealKind === 'MAIN_MEAL') byMealKind.mainMealSatang += shareSatang;
    else if (entry.mealKind === 'SNACK_AND_DRINK') byMealKind.snackAndDrinkSatang += shareSatang;
    else byMealKind.unspecifiedSatang += shareSatang;
    if (entry.shares.length > 1) bySharing.sharedMealSatang += shareSatang;
    else bySharing.soloMealSatang += shareSatang;
  }
  return { byMealKind, bySharing };
}

export function expectedSpentBy(budgetSatang: number, daysPassed: number, daysInCycle: number): number {
  return divideRoundingHalfAwayFromZero(budgetSatang * daysPassed, daysInCycle);
}

export interface MemberInCycle {
  memberId: string;
  budgetSatang: number | null;
  cycle: Cycle;
  today: string;
}

export function foodSpentOnDates(entries: FoodSpendingEntry[], memberId: string): Map<string, number> {
  const spentOn = new Map<string, number>();
  for (const entry of entries) {
    const date = calendarDateOf(entry.date);
    spentOn.set(date, (spentOn.get(date) ?? 0) + shareOf(entry, memberId));
  }
  return spentOn;
}

export function dailyFoodOf(entries: FoodSpendingEntry[], { memberId, budgetSatang, cycle, today }: MemberInCycle) {
  const spentOn = foodSpentOnDates(entries, memberId);
  let spentSoFarSatang = 0;
  return datesOf(cycle).map((date, index) => {
    const expectedSoFarSatang = budgetSatang === null ? null : expectedSpentBy(budgetSatang, index + 1, cycle.days);
    if (date > today) return { date, spentSatang: null, spentSoFarSatang: null, expectedSoFarSatang };
    const spentSatang = spentOn.get(date) ?? 0;
    spentSoFarSatang += spentSatang;
    return { date, spentSatang, spentSoFarSatang, expectedSoFarSatang };
  });
}
