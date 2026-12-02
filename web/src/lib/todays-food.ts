import { formatBaht } from './format';

export interface AllowanceNote {
  over: boolean;
  text: string;
}

export function todayAgainstAllowance(todayAgainstDailyAllowanceSatang: number | null): AllowanceNote | null {
  if (todayAgainstDailyAllowanceSatang === null) return null;
  if (todayAgainstDailyAllowanceSatang < 0) {
    return { over: true, text: `เกินงบต่อวัน ${formatBaht(-todayAgainstDailyAllowanceSatang)}` };
  }
  return { over: false, text: `อยู่ในงบต่อวัน เหลือ ${formatBaht(todayAgainstDailyAllowanceSatang)}` };
}
