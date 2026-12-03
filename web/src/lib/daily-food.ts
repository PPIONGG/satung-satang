import type { DailyFood, MemberFoodBudget } from './api';
import type { BarNote } from './budget-pace';
import { type CalendarDate, formatBaht, formatWeekdayAndDay } from './format';

export interface DailyFoodRow {
  date: CalendarDate;
  day: string;
  remainingDailyAllowance: string;
  spent: string;
  outcome: BarNote | null;
  note: string | null;
}

function outcomeOfDayThatEnded(againstSatang: number, savedSatang: number, refilledSatang: number): Pick<DailyFoodRow, 'outcome' | 'note'> {
  if (againstSatang < 0) return { outcome: { over: true, text: `เกิน ${formatBaht(-againstSatang)}` }, note: 'หารไปวันที่เหลือ' };
  if (savedSatang > 0) {
    return {
      outcome: { over: false, text: `ประหยัด ${formatBaht(savedSatang)}` },
      note: refilledSatang > 0 ? 'ส่วนที่เหลือเติมคืนวันที่กินเกิน' : null,
    };
  }
  if (againstSatang > 0 && refilledSatang > 0) {
    return { outcome: { over: false, text: `กินน้อยกว่า ${formatBaht(againstSatang)}` }, note: 'เติมคืนวันที่กินเกิน' };
  }
  return { outcome: { over: false, text: 'พอดี' }, note: null };
}

function rowOf(day: DailyFood, today: CalendarDate | null): DailyFoodRow | null {
  if (day.spentSatang === null || day.remainingDailyAllowanceSatang === null || day.againstRemainingDailyAllowanceSatang === null) return null;
  const name = formatWeekdayAndDay(day.date);
  const remainingDailyAllowance = `ใช้ได้ ${formatBaht(day.remainingDailyAllowanceSatang)}`;
  if (day.date === today) {
    return {
      date: day.date,
      day: `วันนี้ ${name}`,
      remainingDailyAllowance,
      spent: `กินแล้ว ${formatBaht(day.spentSatang)}`,
      outcome: null,
      note: 'ยังไม่นับ จนกว่าจะจบวัน',
    };
  }
  return {
    date: day.date,
    day: name,
    remainingDailyAllowance,
    spent: day.spentSatang === 0 ? 'ไม่ได้จดค่ากิน' : `กิน ${formatBaht(day.spentSatang)}`,
    ...outcomeOfDayThatEnded(day.againstRemainingDailyAllowanceSatang, day.savedSatang ?? 0, day.refilledSatang ?? 0),
  };
}

export interface SavedSummary {
  deducted: string | null;
  total: string;
}

export interface DailyFoodList {
  rows: DailyFoodRow[];
  summary: SavedSummary;
}

export function dailyFoodList(
  { dailyFood, savedSatang, savedDeductedSatang }: Pick<MemberFoodBudget, 'dailyFood' | 'savedSatang' | 'savedDeductedSatang'>,
  today: CalendarDate | null,
): DailyFoodList | null {
  const rows = dailyFood
    .map((day) => rowOf(day, today))
    .filter((row) => row !== null)
    .reverse();
  if (savedSatang === null || rows.length === 0) return null;
  return {
    rows,
    summary: {
      deducted: savedDeductedSatang ? `หักออก ${formatBaht(savedDeductedSatang)} เพราะกินจนงบเหลือไม่พอ` : null,
      total: `รวมประหยัดได้ ${formatBaht(savedSatang)}`,
    },
  };
}

const RECENT_DAYS = 7;

export function hasEarlierDailyFood(rows: readonly DailyFoodRow[]): boolean {
  return rows.length > RECENT_DAYS;
}

export function recentDailyFood(rows: readonly DailyFoodRow[], wholeCycle: boolean): readonly DailyFoodRow[] {
  return wholeCycle ? rows : rows.slice(0, RECENT_DAYS);
}

export type FoodBudgetPartKey = 'spent' | 'saved' | 'spendable';

export interface FoodBudgetPart {
  key: FoodBudgetPartKey;
  label: string;
  amountSatang: number;
  amountText: string;
}

export type FoodBudgetSplit = Pick<MemberFoodBudget, 'budgetSatang' | 'overBudget' | 'spentSatang' | 'savedSatang' | 'spendableSatang' | 'remainingSatang'>;

export function foodBudgetParts(row: FoodBudgetSplit): FoodBudgetPart[] | null {
  if (row.budgetSatang === null || row.savedSatang === null || row.spendableSatang === null || row.overBudget) return null;
  const part = (key: FoodBudgetPartKey, label: string, amountSatang: number): FoodBudgetPart => ({
    key,
    label,
    amountSatang,
    amountText: formatBaht(amountSatang),
  });
  return [part('spent', 'ใช้ไป', row.spentSatang), part('saved', 'ประหยัดได้', row.savedSatang), part('spendable', 'ยังใช้ได้', row.spendableSatang)];
}

export function overFoodBudgetNote(row: Pick<FoodBudgetSplit, 'overBudget' | 'remainingSatang'>): BarNote | null {
  if (!row.overBudget || row.remainingSatang === null) return null;
  return { over: true, text: `เกินงบ ${formatBaht(-row.remainingSatang)}` };
}
