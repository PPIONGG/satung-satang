import { ApiError } from './api-error';

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;
const THAI_OFFSET_MS = 7 * 60 * 60 * 1000;

export function thaiDate(instant: Date): string {
  return new Date(instant.getTime() + THAI_OFFSET_MS).toISOString().slice(0, 10);
}

export function calendarDateOf(storedDate: Date): string {
  return storedDate.toISOString().slice(0, 10);
}

export function storedDateOf(calendarDate: string): Date {
  return new Date(`${calendarDate}T00:00:00.000Z`);
}

export function parseCalendarDate(raw: unknown): string {
  if (typeof raw !== 'string' || !isRealCalendarDate(raw)) throw new ApiError(400, 'INVALID_DATE', 'วันที่ไม่ถูกต้อง');
  return raw;
}

function isRealCalendarDate(text: string): boolean {
  if (!CALENDAR_DATE.test(text)) return false;
  const stored = storedDateOf(text);
  return !Number.isNaN(stored.getTime()) && calendarDateOf(stored) === text;
}
