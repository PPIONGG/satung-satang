export const SATANG_PER_BAHT = 100;
export const BASIS_POINTS_PER_PERCENT = 100;
const groupedDigits = new Intl.NumberFormat('en-US');
const shortThaiDate = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC',
});
const thaiDayNumber = new Intl.DateTimeFormat('th-TH', { day: 'numeric', timeZone: 'UTC' });
const WEEKDAY_ABBREVIATIONS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

export type CalendarDate = string;

export function formatBaht(satang: number): string {
  const baht = Math.trunc(satang / SATANG_PER_BAHT);
  const remainder = satang % SATANG_PER_BAHT;
  const whole = `฿${groupedDigits.format(baht)}`;
  return remainder === 0 ? whole : `${whole}.${String(remainder).padStart(2, '0')}`;
}

export function formatSignedBaht(satang: number): string {
  return satang < 0 ? '-' + formatBaht(-satang) : formatBaht(satang);
}

export function formatPercent(basisPoints: number): string {
  const hundredths = Math.abs(basisPoints) % 100;
  const whole = (Math.abs(basisPoints) - hundredths) / 100;
  const sign = basisPoints < 0 ? '-' : '';
  return sign + whole + (hundredths === 0 ? '' : '.' + String(hundredths).padStart(2, '0')) + '%';
}

function midnightUtc(date: CalendarDate): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

export function formatShortThaiDate(date: CalendarDate): string {
  return shortThaiDate.format(midnightUtc(date));
}

const thaiMonthAndYear = new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const thaiDayAndMonth = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const thaiWeekdayAndDate = new Intl.DateTimeFormat('th-TH', {
  weekday: 'long',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

const thaiYear = new Intl.DateTimeFormat('th-TH', { year: 'numeric', timeZone: 'UTC' });

export function formatThaiYear(year: number): string {
  return thaiYear.format(new Date(Date.UTC(year, 0, 1))).replace(/[^0-9]/g, '');
}

function firstDayOfCycleMonth(namedAfter: string): Date {
  return midnightUtc(namedAfter + '-01');
}

export function formatCycleName(namedAfter: string): string {
  return 'รอบเดือน' + thaiMonthAndYear.format(firstDayOfCycleMonth(namedAfter));
}

const thaiShortMonthAndYear = new Intl.DateTimeFormat('th-TH', { month: 'short', year: '2-digit', timeZone: 'UTC' });

const thaiShortMonth = new Intl.DateTimeFormat('th-TH', { month: 'short', timeZone: 'UTC' });

export function formatMonthShort(monthOfYear: number): string {
  return thaiShortMonth.format(new Date(Date.UTC(2000, monthOfYear - 1, 1)));
}

export function formatCycleMonthShort(namedAfter: string): string {
  return thaiShortMonth.format(firstDayOfCycleMonth(namedAfter));
}

export function formatShortCycleName(namedAfter: string): string {
  return thaiShortMonthAndYear.format(firstDayOfCycleMonth(namedAfter));
}

export function formatDateRange(start: CalendarDate, end: CalendarDate): string {
  return thaiDayAndMonth.format(midnightUtc(start)) + ' – ' + formatShortThaiDate(end);
}

export function formatDayHeading(date: CalendarDate): string {
  return thaiWeekdayAndDate.format(midnightUtc(date));
}

const thaiDateAndTime = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'short',
  year: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Bangkok',
});

export function formatThaiDateTime(instant: string): string {
  return thaiDateAndTime.format(new Date(instant));
}

export function dayOfMonth(date: CalendarDate): string {
  return thaiDayNumber.format(midnightUtc(date));
}

export function weekdayAbbreviation(date: CalendarDate): string {
  return WEEKDAY_ABBREVIATIONS[midnightUtc(date).getUTCDay()];
}

export function daysBefore(date: CalendarDate, days: number): CalendarDate {
  return new Date(midnightUtc(date).getTime() - days * DAY_MS).toISOString().slice(0, 10);
}

export function formatWeekdayAndDay(date: CalendarDate): string {
  return `${weekdayAbbreviation(date)}. ${thaiDayAndMonth.format(midnightUtc(date))}`;
}
