const THAI_OFFSET_MS = 7 * 60 * 60 * 1000;

export function thaiDate(instant: Date): string {
  return new Date(instant.getTime() + THAI_OFFSET_MS).toISOString().slice(0, 10);
}
