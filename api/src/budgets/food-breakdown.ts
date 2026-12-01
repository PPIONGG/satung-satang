import type { MealKind } from '@prisma/client';

export interface FoodSpendingEntry {
  mealKind: MealKind | null;
  shares: { memberId: string; amountSatang: number }[];
}

export function foodBreakdownOf(entries: FoodSpendingEntry[], memberId: string) {
  const byMealKind = { mainMealSatang: 0, snackAndDrinkSatang: 0, unspecifiedSatang: 0 };
  const bySharing = { sharedMealSatang: 0, soloMealSatang: 0 };
  for (const entry of entries) {
    const shareSatang = entry.shares.find((share) => share.memberId === memberId)?.amountSatang ?? 0;
    if (entry.mealKind === 'MAIN_MEAL') byMealKind.mainMealSatang += shareSatang;
    else if (entry.mealKind === 'SNACK_AND_DRINK') byMealKind.snackAndDrinkSatang += shareSatang;
    else byMealKind.unspecifiedSatang += shareSatang;
    if (entry.shares.length > 1) bySharing.sharedMealSatang += shareSatang;
    else bySharing.soloMealSatang += shareSatang;
  }
  return { byMealKind, bySharing };
}
