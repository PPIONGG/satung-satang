import Link from 'next/link';
import type { Cycle } from '@/lib/api';
import { type CalendarDate, formatCycleName, formatDateRange } from '@/lib/format';

type CyclePage = '/' | '/entries' | '/food-budget';

const cycleLinkClass =
  'flex min-h-11 items-center px-3 text-label ring-1 ring-line ring-inset outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

export function cycleQuery(dateInCycle: CalendarDate | undefined): string {
  return dateInCycle ? `?cycle=${encodeURIComponent(dateInCycle)}` : '';
}

export function cyclePath(page: CyclePage, dateInCycle: CalendarDate | undefined): string {
  return page + cycleQuery(dateInCycle);
}

export function CycleSwitcher({ cycle, page }: { cycle: Cycle; page: CyclePage }) {
  return (
    <nav aria-label="รอบบัญชี" className="flex items-center justify-between gap-2">
      <Link href={cyclePath(page, cycle.previousStart)} aria-label="รอบบัญชีก่อนหน้า" className={cycleLinkClass}>
        ก่อนหน้า
      </Link>
      <div className="flex min-w-0 flex-col items-center text-center">
        <span className="text-label-lg">{formatCycleName(cycle.namedAfter)}</span>
        <span className="text-caption text-ink-2">
          {formatDateRange(cycle.start, cycle.end)} · {cycle.days} วัน
        </span>
      </div>
      <Link href={cyclePath(page, cycle.nextStart)} aria-label="รอบบัญชีถัดไป" className={cycleLinkClass}>
        ถัดไป
      </Link>
    </nav>
  );
}
