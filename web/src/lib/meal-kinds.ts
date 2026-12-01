import type { MealKind } from './api';

const MEAL_KIND_LABELS: Record<MealKind, string> = {
  MAIN_MEAL: 'มื้อหลัก',
  SNACK_AND_DRINK: 'ขนมและเครื่องดื่ม',
};

export const MEAL_KINDS = (Object.keys(MEAL_KIND_LABELS) as MealKind[]).map((value) => ({
  value,
  label: MEAL_KIND_LABELS[value],
}));

export function mealKindLabel(kind: MealKind): string {
  return MEAL_KIND_LABELS[kind];
}
