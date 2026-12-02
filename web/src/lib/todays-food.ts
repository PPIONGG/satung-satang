import { formatBaht } from './format';

export interface AllowanceNote {
  over: boolean;
  text: string;
}

export function todayAgainstAllowance(todayAgainstDailyAllowanceSatang: number | null): AllowanceNote | null {
  if (todayAgainstDailyAllowanceSatang === null) return null;
  if (todayAgainstDailyAllowanceSatang < 0) {
    return { over: true, text: `เกินที่ใช้ได้วันนี้ ${formatBaht(-todayAgainstDailyAllowanceSatang)}` };
  }
  return { over: false, text: `วันนี้ยังใช้ได้อีก ${formatBaht(todayAgainstDailyAllowanceSatang)}` };
}
