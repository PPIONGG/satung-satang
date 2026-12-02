import { formatBaht } from './format';

export interface AllowanceNote {
  over: boolean;
  text: string;
}

export function todayAgainstAllowance(todayAgainstRemainingDailyAllowanceSatang: number | null): AllowanceNote | null {
  if (todayAgainstRemainingDailyAllowanceSatang === null) return null;
  if (todayAgainstRemainingDailyAllowanceSatang < 0) {
    return { over: true, text: `เกินที่ใช้ได้วันนี้ ${formatBaht(-todayAgainstRemainingDailyAllowanceSatang)}` };
  }
  return { over: false, text: `วันนี้ยังใช้ได้อีก ${formatBaht(todayAgainstRemainingDailyAllowanceSatang)}` };
}
