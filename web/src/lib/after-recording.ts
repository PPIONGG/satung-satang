import type { CalendarDate } from './format';

export function pageAfterRecording(pathname: string, saved: { id: string; date: CalendarDate }): string | null {
  if (pathname !== '/entries') return null;
  return `/entries?cycle=${saved.date}&recorded=${saved.id}`;
}
