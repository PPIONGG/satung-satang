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
