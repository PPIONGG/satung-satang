import type { Metadata } from 'next';
import Link from 'next/link';
import { ScreenTitle } from '@/components/page-parts';
import { apiGet, type Cycle, type Entry } from '@/lib/api';
import { entryTypeLabel } from '@/lib/entry-types';
import { formatBaht, formatCycleName, formatDateRange, formatDayHeading } from '@/lib/format';

export const metadata: Metadata = { title: 'รายการ' };

const cycleLinkClass =
  'flex min-h-11 items-center px-3 text-label ring-1 ring-line ring-inset outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

function entriesPath(dateInCycle: string | undefined): string {
  return dateInCycle ? `/entries?cycle=${encodeURIComponent(dateInCycle)}` : '/entries';
}

function groupByDay(entries: Entry[]): { date: string; entries: Entry[] }[] {
  const days: { date: string; entries: Entry[] }[] = [];
  for (const entry of entries) {
    const lastDay = days.at(-1);
    if (lastDay?.date === entry.date) lastDay.entries.push(entry);
    else days.push({ date: entry.date, entries: [entry] });
  }
  return days;
}

function ownershipLabel(entry: Entry): string {
  if (entry.owner) return `ของ${entry.owner.displayName}`;
  if (entry.shares.length === 1) return `ของ${entry.shares[0].member.displayName}`;
  return entry.shares.map((share) => `${share.member.displayName} ${formatBaht(share.amountSatang)}`).join(' · ');
}

export default async function EntriesPage({
  searchParams,
}: {
  searchParams: Promise<{ recorded?: string; cycle?: string }>;
}) {
  const { recorded, cycle: dateInCycle } = await searchParams;
  const result = await apiGet<{ cycle: Cycle; entries: Entry[] }>(entriesPath(dateInCycle));
  const recordedEntry = result.ok ? result.data.entries.find((entry) => entry.id === recorded) : undefined;

  return (
    <>
      <ScreenTitle>รายการ</ScreenTitle>
      {recordedEntry && (
        <p role="status" className="bg-primary-soft px-4 py-3 text-body">
          บันทึก “{recordedEntry.title}” {formatBaht(recordedEntry.totalSatang)} แล้ว
        </p>
      )}
      {!result.ok ? (
        <p role="alert" className="text-body text-over">
          {result.message}
        </p>
      ) : (
        <>
          <CycleSwitcher cycle={result.data.cycle} />
          {result.data.entries.length === 0 ? (
            <p className="border-t-3 border-ink pt-2 text-body text-ink-2">
              รอบบัญชีนี้ยังไม่มีรายการ แตะปุ่ม + เพื่อบันทึกรายการ
            </p>
          ) : (
            groupByDay(result.data.entries).map((day) => (
              <section key={day.date} className="flex flex-col">
                <h2 className="border-t-3 border-ink pt-2 text-section-title">{formatDayHeading(day.date)}</h2>
                <ul className="flex flex-col">
                  {day.entries.map((entry) => (
                    <EntryRow key={entry.id} entry={entry} />
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </>
  );
}

function CycleSwitcher({ cycle }: { cycle: Cycle }) {
  return (
    <nav aria-label="รอบบัญชี" className="flex items-center justify-between gap-2">
      <Link href={entriesPath(cycle.previousStart)} aria-label="รอบบัญชีก่อนหน้า" className={cycleLinkClass}>
        ก่อนหน้า
      </Link>
      <div className="flex min-w-0 flex-col items-center text-center">
        <span className="text-label-lg">{formatCycleName(cycle.namedAfter)}</span>
        <span className="text-caption text-ink-2">
          {formatDateRange(cycle.start, cycle.end)} · {cycle.days} วัน
        </span>
      </div>
      <Link href={entriesPath(cycle.nextStart)} aria-label="รอบบัญชีถัดไป" className={cycleLinkClass}>
        ถัดไป
      </Link>
    </nav>
  );
}

function EntryRow({ entry }: { entry: Entry }) {
  return (
    <li className="flex items-start justify-between gap-3 border-b border-line py-3">
      <div className="flex min-w-0 flex-col">
        <span className="truncate text-body">{entry.title}</span>
        <span className="text-caption text-ink-2">
          {[entryTypeLabel(entry.type), entry.category?.name].filter(Boolean).join(' · ')}
        </span>
        <span className="text-caption text-ink-2">{ownershipLabel(entry)}</span>
        {entry.note && <span className="text-caption break-words text-ink-2">{entry.note}</span>}
      </div>
      <span className="shrink-0 text-figure-sm tabular-nums">{formatBaht(entry.totalSatang)}</span>
    </li>
  );
}
