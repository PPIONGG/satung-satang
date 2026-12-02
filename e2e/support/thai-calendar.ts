const THAILAND_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const LATEST_DAY_EVERY_MONTH_HAS = 28;

export function cycleStartDayAtLeastDaysAgo(days: number): number {
  const thailandDateDaysAgo = new Date(Date.now() + THAILAND_OFFSET_MS - days * DAY_MS);
  return Math.min(thailandDateDaysAgo.getUTCDate(), LATEST_DAY_EVERY_MONTH_HAS);
}
