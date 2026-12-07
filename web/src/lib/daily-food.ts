import type { DailyFood, MemberFoodBudget } from './api';
import type { ChartColour } from '@/components/charts/chart-colour';
import type { BarNote } from './budget-pace';
import { type Axis, cappedAxis } from './chart-axis';
import { type CalendarDate, formatBaht, formatWeekdayAndDay, SATANG_PER_BAHT } from './format';

export interface DailyFoodRow {
  date: CalendarDate;
  day: string;
  spent: string;
  outcome: BarNote | null;
  note: string | null;
}

function outcomeOfDayThatEnded(againstDailyAllowanceSatang: number): BarNote {
  if (againstDailyAllowanceSatang < 0) return { over: true, text: `เกิน ${formatBaht(-againstDailyAllowanceSatang)}` };
  if (againstDailyAllowanceSatang === 0) return { over: false, text: 'พอดี' };
  return { over: false, text: `ประหยัด ${formatBaht(againstDailyAllowanceSatang)}` };
}

function rowOf(day: DailyFood, today: CalendarDate | null): DailyFoodRow | null {
  if (day.spentSatang === null) return null;
  const name = formatWeekdayAndDay(day.date);
  if (day.date === today) {
    return { date: day.date, day: `วันนี้ ${name}`, spent: `กินแล้ว ${formatBaht(day.spentSatang)}`, outcome: null, note: 'ยังไม่นับ จนกว่าจะจบวัน' };
  }
  if (day.againstDailyAllowanceSatang === null) return null;
  return {
    date: day.date,
    day: name,
    spent: day.spentSatang === 0 ? 'ไม่ได้จดค่ากิน' : `กิน ${formatBaht(day.spentSatang)}`,
    outcome: outcomeOfDayThatEnded(day.againstDailyAllowanceSatang),
    note: null,
  };
}

export interface SavedNote {
  over: boolean;
  label: string;
  amount: string;
}

export function savedNote(savedSatang: number): SavedNote {
  if (savedSatang < 0) return { over: true, label: 'กินเกินไป', amount: formatBaht(-savedSatang) };
  return { over: false, label: 'ประหยัดได้', amount: formatBaht(savedSatang) };
}

export function dailyFoodRows(
  { dailyFood, savedSatang }: Pick<MemberFoodBudget, 'dailyFood' | 'savedSatang'>,
  today: CalendarDate | null,
): DailyFoodRow[] {
  if (savedSatang === null) return [];
  return dailyFood
    .map((day) => rowOf(day, today))
    .filter((row) => row !== null)
    .reverse();
}

export function dailyListToggleLabel(open: boolean, dayCount: number): string {
  return open ? 'ซ่อนรายวัน' : `ดูรายวัน (${dayCount} วัน)`;
}

export interface FoodDayContext {
  today: CalendarDate | null;
  dailyAllowanceSatang: number;
  todayAgainstDailyAllowanceSatang: number | null;
}

function againstDailyAllowanceOf(day: DailyFood, context: FoodDayContext): number | null {
  return day.date === context.today ? context.todayAgainstDailyAllowanceSatang : day.againstDailyAllowanceSatang;
}

function wentOver(day: DailyFood, context: FoodDayContext): boolean {
  return (againstDailyAllowanceOf(day, context) ?? 0) < 0;
}

export function foodDayReadout(day: DailyFood, context: FoodDayContext): string {
  const name = formatWeekdayAndDay(day.date);
  if (day.spentSatang === null) return `${name} ยังไม่ถึง`;
  const against = againstDailyAllowanceOf(day, context);
  if (day.date === context.today) {
    const eaten = `วันนี้ ${name} กินแล้ว ${formatBaht(day.spentSatang)} จากงบต่อวัน ${formatBaht(context.dailyAllowanceSatang)}`;
    return against !== null && against < 0 ? `${eaten} · เกิน ${formatBaht(-against)}` : eaten;
  }
  const eaten = day.spentSatang === 0 ? `${name} ไม่ได้จดค่ากิน` : `${name} กิน ${formatBaht(day.spentSatang)}`;
  return against === null ? eaten : `${eaten} · ${outcomeOfDayThatEnded(against).text}`;
}

export function foodDayBarColour(day: DailyFood, context: FoodDayContext, withinColour: ChartColour): ChartColour {
  return wentOver(day, context) ? 'over' : withinColour;
}

export function foodDayAxis(dailyFood: readonly DailyFood[], dailyAllowanceSatang: number): Axis {
  return cappedAxis([...dailyFood.map((day) => day.spentSatang), dailyAllowanceSatang], { minimumStep: SATANG_PER_BAHT });
}

export type FoodBudgetPartKey = 'spent' | 'remaining';

export interface FoodBudgetPart {
  key: FoodBudgetPartKey;
  label: string;
  amountSatang: number;
  amountText: string;
}

export type FoodBudgetSplit = Pick<MemberFoodBudget, 'overBudget' | 'spentSatang' | 'remainingSatang'>;

export function foodBudgetParts(row: FoodBudgetSplit): FoodBudgetPart[] | null {
  if (row.remainingSatang === null || row.overBudget) return null;
  const part = (key: FoodBudgetPartKey, label: string, amountSatang: number): FoodBudgetPart => ({
    key,
    label,
    amountSatang,
    amountText: formatBaht(amountSatang),
  });
  return [part('spent', 'ใช้ไป', row.spentSatang), part('remaining', 'เหลือ', row.remainingSatang)];
}

export function overFoodBudgetNote(row: Pick<FoodBudgetSplit, 'overBudget' | 'remainingSatang'>): BarNote | null {
  if (!row.overBudget || row.remainingSatang === null) return null;
  return { over: true, text: `เกินงบ ${formatBaht(-row.remainingSatang)}` };
}
