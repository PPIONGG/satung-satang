import type { ChartColour } from '@/components/charts/chart-colour';
import { type CalendarDate, dayOfMonth, formatBaht, formatWeekdayAndDay } from './format';

export interface DailyExpense {
  date: CalendarDate;
  expenseSatang: number | null;
  overAverageSatang: number | null;
}

export function dailyBarColour(day: DailyExpense): ChartColour {
  return (day.overAverageSatang ?? 0) > 0 ? 'day-over' : 'day-bar';
}

export function dailyExpenseReadout(day: DailyExpense): string {
  const name = formatWeekdayAndDay(day.date);
  if (day.expenseSatang === null) return `${name} ยังไม่ถึง`;
  const spent = `${name} ใช้ไป ${formatBaht(day.expenseSatang)}`;
  return (day.overAverageSatang ?? 0) > 0 ? `${spent} · เกินค่าเฉลี่ย ${formatBaht(day.overAverageSatang ?? 0)}` : spent;
}

export function clippedBarLabel(day: DailyExpense): string | undefined {
  return day.expenseSatang === null ? undefined : formatBaht(day.expenseSatang);
}

const LABEL_EVERY_DAYS = 7;
const ROOM_AROUND_TODAY_DAYS = 3;

export function dailyAxisLabels(dates: readonly CalendarDate[], today: CalendarDate | null): string[] {
  const todayIndex = today === null ? -1 : dates.indexOf(today);
  const nearToday = (index: number) => todayIndex !== -1 && Math.abs(index - todayIndex) <= ROOM_AROUND_TODAY_DAYS;
  return dates.map((date, index) => {
    if (index === todayIndex) return 'วันนี้';
    if (nearToday(index)) return '';
    return index % LABEL_EVERY_DAYS === 0 ? dayOfMonth(date) : '';
  });
}

export function dayExpenseOf(days: readonly DailyExpense[], date: CalendarDate): number {
  return days.find((day) => day.date === date)?.expenseSatang ?? 0;
}
