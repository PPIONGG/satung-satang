const THAILAND_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const LAST_DAY_IN_EVERY_MONTH = 28;

export function cycleStartDayAtLeastDaysAgo(days: number): number {
  const thereInThailand = new Date(Date.now() + THAILAND_OFFSET_MS - days * DAY_MS);
  return Math.min(thereInThailand.getUTCDate(), LAST_DAY_IN_EVERY_MONTH);
}
