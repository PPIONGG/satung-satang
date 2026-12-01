import type { Metadata } from 'next';
import { ScreenTitle } from '@/components/page-parts';
import { apiGet, type Entry } from '@/lib/api';
import { entryTypeLabel } from '@/lib/entry-types';
import { formatBaht, formatShortThaiDate } from '@/lib/format';

export const metadata: Metadata = { title: 'รายการ' };

export default async function EntriesPage({ searchParams }: { searchParams: Promise<{ recorded?: string }> }) {
  const { recorded } = await searchParams;
  const result = await apiGet<{ entries: Entry[] }>('/entries');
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
      ) : result.data.entries.length === 0 ? (
        <p className="border-t-3 border-ink pt-2 text-body text-ink-2">ยังไม่มีรายการ แตะปุ่ม + เพื่อบันทึกรายการแรก</p>
      ) : (
        <ul className="flex flex-col border-t-3 border-ink">
          {result.data.entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
    </>
  );
}

function EntryRow({ entry }: { entry: Entry }) {
  return (
    <li className="flex items-start justify-between gap-3 border-b border-line py-3">
      <div className="flex min-w-0 flex-col">
        <span className="truncate text-body">{entry.title}</span>
        <span className="text-caption text-ink-2">
          {[entryTypeLabel(entry.type), entry.category?.name, formatShortThaiDate(entry.date)].filter(Boolean).join(' · ')}
        </span>
        {entry.note && <span className="text-caption break-words text-ink-2">{entry.note}</span>}
      </div>
      <span className="shrink-0 text-figure-sm tabular-nums">{formatBaht(entry.totalSatang)}</span>
    </li>
  );
}
