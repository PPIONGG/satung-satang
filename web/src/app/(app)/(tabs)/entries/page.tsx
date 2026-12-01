import type { Metadata } from 'next';
import Link from 'next/link';
import { CycleSwitcher, cycleQuery } from '@/components/cycle-switcher';
import { ScreenTitle } from '@/components/page-parts';
import { apiGet, type Cycle, type Entry } from '@/lib/api';
import { ownershipLabel } from '@/lib/entry-ownership';
import { entryTypeLabel } from '@/lib/entry-types';
import { formatBaht, formatDayHeading } from '@/lib/format';

export const metadata: Metadata = { title: 'รายการ' };

function groupByDay(entries: Entry[]): { date: string; entries: Entry[] }[] {
  const days: { date: string; entries: Entry[] }[] = [];
  for (const entry of entries) {
    const lastDay = days.at(-1);
    if (lastDay?.date === entry.date) lastDay.entries.push(entry);
    else days.push({ date: entry.date, entries: [entry] });
  }
  return days;
}

export default async function EntriesPage({
  searchParams,
}: {
  searchParams: Promise<{ recorded?: string; cycle?: string }>;
}) {
  const { recorded, cycle: dateInCycle } = await searchParams;
  const result = await apiGet<{ cycle: Cycle; entries: Entry[] }>('/entries' + cycleQuery(dateInCycle));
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
          <CycleSwitcher cycle={result.data.cycle} page="/entries" />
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

function EntryRow({ entry }: { entry: Entry }) {
  return (
    <li className="border-b border-line">
      <Link
        href={`/entries/${entry.id}`}
        className="flex items-start justify-between gap-3 py-3 outline-none focus-visible:outline-2 focus-visible:outline-ink"
      >
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-body">{entry.title}</span>
          <span className="text-caption text-ink-2">
            {[entryTypeLabel(entry.type), entry.category?.name].filter(Boolean).join(' · ')}
          </span>
          <span className="text-caption text-ink-2">{ownershipLabel(entry)}</span>
          {entry.note && <span className="text-caption wrap-break-word text-ink-2">{entry.note}</span>}
        </div>
        <span className="shrink-0 text-figure-sm tabular-nums">{formatBaht(entry.totalSatang)}</span>
      </Link>
    </li>
  );
}
