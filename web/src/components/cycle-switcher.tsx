import Link from 'next/link';
import { secondaryButtonClass } from '@/components/page-parts';
import type { Cycle } from '@/lib/api';
import { type CalendarDate, formatCycleName, formatDateRange } from '@/lib/format';

type CyclePage = '/' | '/entries' | '/food-budget';

export function cycleQuery(dateInCycle: CalendarDate | undefined): string {
  return dateInCycle ? `?cycle=${encodeURIComponent(dateInCycle)}` : '';
}

export function cyclePath(page: CyclePage, dateInCycle: CalendarDate | undefined): string {
  return page + cycleQuery(dateInCycle);
}

export function CycleSwitcher({ cycle, page }: { cycle: Cycle; page: CyclePage }) {
  return (
    <nav aria-label="รอบบัญชี" className="flex items-center justify-between gap-2">
      <Link href={cyclePath(page, cycle.previousStart)} aria-label="รอบบัญชีก่อนหน้า" className={secondaryButtonClass}>
        ก่อนหน้า
      </Link>
      <div className="flex min-w-0 flex-col items-center text-center">
        <span className="text-label-lg">{formatCycleName(cycle.namedAfter)}</span>
        <span className="text-caption text-ink-2">
          {formatDateRange(cycle.start, cycle.end)} · {cycle.days} วัน
        </span>
      </div>
      <Link href={cyclePath(page, cycle.nextStart)} aria-label="รอบบัญชีถัดไป" className={secondaryButtonClass}>
        ถัดไป
      </Link>
    </nav>
  );
}
