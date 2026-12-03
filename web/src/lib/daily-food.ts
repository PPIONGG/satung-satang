import type { DailyFood, MemberFoodBudget } from './api';
import type { BarNote } from './budget-pace';
import { type CalendarDate, formatBaht, formatWeekdayAndDay } from './format';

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

export interface DailyFoodList {
  rows: DailyFoodRow[];
  total: BarNote;
}

export function dailyFoodList(
  { dailyFood, savedSatang }: Pick<MemberFoodBudget, 'dailyFood' | 'savedSatang'>,
  today: CalendarDate | null,
): DailyFoodList | null {
  const rows = dailyFood
    .map((day) => rowOf(day, today))
    .filter((row) => row !== null)
    .reverse();
  if (savedSatang === null || rows.length === 0) return null;
  const saved = savedNote(savedSatang);
  return { rows, total: { over: saved.over, text: `รวม${saved.label} ${saved.amount}` } };
}

const RECENT_DAYS = 7;

export function hasEarlierDailyFood(rows: readonly DailyFoodRow[]): boolean {
  return rows.length > RECENT_DAYS;
}

export function recentDailyFood(rows: readonly DailyFoodRow[], wholeCycle: boolean): readonly DailyFoodRow[] {
  return wholeCycle ? rows : rows.slice(0, RECENT_DAYS);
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
