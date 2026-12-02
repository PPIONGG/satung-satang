import type { Entry } from './api';
import type { CalendarDate } from './format';

function belongsTo(entry: Entry, memberId: string): boolean {
  return entry.owner?.id === memberId || entry.shares.some((share) => share.member.id === memberId);
}

export function todaysEntriesOf(entries: readonly Entry[], memberId: string, today: CalendarDate): Entry[] {
  return entries.filter((entry) => entry.date === today && belongsTo(entry, memberId));
}
