import type { DailyFood, MemberFoodBudget } from './api';
import { formatBaht, formatWeekdayAndDay } from './format';
import type { AllowanceNote } from './todays-food';

type LineStatus = Pick<MemberFoodBudget, 'overBudget' | 'remainingSatang' | 'expectedSpentSatang' | 'againstExpectedSatang'>;

export function lineMessage(row: LineStatus): AllowanceNote | null {
  if (row.againstExpectedSatang === null || row.expectedSpentSatang === 0) return null;
  if (row.overBudget) return { over: true, text: `เกินงบ ${formatBaht(-(row.remainingSatang ?? 0))}` };
  if (row.againstExpectedSatang < 0) return { over: true, text: `เกินเส้นไป ${formatBaht(-row.againstExpectedSatang)}` };
  if (row.againstExpectedSatang === 0) return { over: false, text: 'ตรงเส้นพอดี' };
  return { over: false, text: `ต่ำกว่าเส้น ${formatBaht(row.againstExpectedSatang)}` };
}

export function budgetBarNote(status: LineStatus & { overBudgetSatang: number | null }): AllowanceNote | null {
  if (status.overBudgetSatang !== null) return { over: true, text: `เกินงบ ${formatBaht(status.overBudgetSatang)}` };
  return lineMessage(status);
}

export function foodDayReadout(day: DailyFood): string {
  const name = formatWeekdayAndDay(day.date);
  if (day.spentSatang === null) return `${name} ยังไม่ถึง`;
  return `${name} สะสม ${formatBaht(day.spentSoFarSatang ?? 0)} · วันนั้น ${formatBaht(day.spentSatang)}`;
}
