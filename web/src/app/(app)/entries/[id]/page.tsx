import type { Metadata } from 'next';
import Link from 'next/link';
import { apiGet, type Entry } from '@/lib/api';
import { ownershipLabel } from '@/lib/entry-ownership';
import { entryTypeLabel } from '@/lib/entry-types';
import { formatBaht, formatDayHeading, formatThaiDateTime } from '@/lib/format';
import { mealKindLabel } from '@/lib/meal-kinds';
import { ClosableScreen, ScreenError } from '@/components/closable-screen';
import { DeleteEntryButton } from './delete-entry-button';

export const metadata: Metadata = { title: 'รายละเอียดรายการ' };

export default async function EntryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await apiGet<{ entry: Entry }>(`/entries/${encodeURIComponent(id)}`);
  const closeHref = result.ok ? `/entries?cycle=${result.data.entry.date}` : '/entries';

  return (
    <ClosableScreen title="รายละเอียดรายการ" closeHref={closeHref}>
      {result.ok ? <EntryDetails entry={result.data.entry} /> : <ScreenError message={result.message} />}
    </ClosableScreen>
  );
}

function EntryDetails({ entry }: { entry: Entry }) {
  const facts: [string, string | null][] = [
    ['ประเภทรายการ', entryTypeLabel(entry.type)],
    ['หมวด', entry.category?.name ?? null],
    ['ชนิดค่ากิน', entry.mealKind ? mealKindLabel(entry.mealKind) : null],
    ['วันที่', formatDayHeading(entry.date)],
    ['เป็นของ', ownershipLabel(entry)],
    ['หมายเหตุ', entry.note],
    ['สร้างโดย', `${entry.createdBy.displayName} · ${formatThaiDateTime(entry.createdAt)}`],
    ['แก้ล่าสุดโดย', `${entry.updatedBy.displayName} · ${formatThaiDateTime(entry.updatedAt)}`],
  ];

  return (
    <>
      <div className="flex flex-col gap-1 bg-paper px-4 py-3">
        <span className="text-body">{entry.title}</span>
        <span className="text-figure-lg tabular-nums">{formatBaht(entry.totalSatang)}</span>
      </div>
      <dl className="flex flex-col border-t-3 border-ink">
        {facts.map(
          ([label, value]) =>
            value && (
              <div key={label} className="flex items-baseline justify-between gap-3 border-b border-line py-3">
                <dt className="shrink-0 text-caption text-ink-2">{label}</dt>
                <dd className="min-w-0 text-right text-body wrap-break-word">{value}</dd>
              </div>
            ),
        )}
      </dl>
      <div className="mt-auto flex flex-col gap-3 pb-[calc(var(--spacing-safe-bottom)+var(--spacing)*3)]">
        <Link
          href={`/entries/${entry.id}/edit`}
          className="flex min-h-12 items-center justify-center bg-primary text-label-lg outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          แก้ไข
        </Link>
        <DeleteEntryButton entryId={entry.id} entryDate={entry.date} />
      </div>
    </>
  );
}
