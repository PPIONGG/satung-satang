import type { CategoryKind } from '@prisma/client';

export const FOOD_AND_DRINKS_KEY = 'food-and-drinks';

export interface DefaultCategory {
  key: string;
  kind: CategoryKind;
  name: string;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  { key: FOOD_AND_DRINKS_KEY, kind: 'EXPENSE', name: 'อาหารและเครื่องดื่ม' },
];

export function isFoodAndDrinks(category: { key: string | null }): boolean {
  return category.key === FOOD_AND_DRINKS_KEY;
}
