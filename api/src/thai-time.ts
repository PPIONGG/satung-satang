/** Thailand is UTC+7 all year round: it has no daylight saving time. */
const THAI_OFFSET_MS = 7 * 60 * 60 * 1000;

/** The calendar date in Thailand at `instant`, as YYYY-MM-DD. */
export function thaiDate(instant: Date): string {
  return new Date(instant.getTime() + THAI_OFFSET_MS).toISOString().slice(0, 10);
}
