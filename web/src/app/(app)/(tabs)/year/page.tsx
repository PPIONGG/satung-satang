import type { Metadata } from 'next';
import Link from 'next/link';
import { cyclePath } from '@/components/cycle-switcher';
import { ScreenTitle } from '@/components/page-parts';
import { apiGet, type YearSummary, type YearTotals } from '@/lib/api';
import { formatBaht, formatCycleName, formatDateRange, formatPercent, formatSignedBaht, formatThaiYear } from '@/lib/format';

export const metadata: Metadata = { title: 'สรุปทั้งปี' };

const yearLinkClass =
  'flex min-h-11 items-center px-3 text-label ring-1 ring-line ring-inset outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

export default async function YearPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const { year: askedYear } = await searchParams;
  const result = await apiGet<YearSummary>(
    askedYear === undefined ? '/year-summary' : `/year-summary?year=${encodeURIComponent(askedYear)}`,
  );

  return (
    <>
      <ScreenTitle>สรุปทั้งปี</ScreenTitle>
      {result.ok ? (
        <Year summary={result.data} />
      ) : (
        <>
          <p role="alert" className="text-body text-over">
            {result.message}
          </p>
          <Link href="/year" className={yearLinkClass}>
            กลับไปปีปัจจุบัน
          </Link>
        </>
      )}
    </>
  );
}

function Year({ summary }: { summary: YearSummary }) {
  return (
    <>
      <nav aria-label="ปี" className="flex items-center justify-between gap-2">
        <Link href={`/year?year=${summary.year - 1}`} aria-label="ปีก่อนหน้า" className={yearLinkClass}>
          ก่อนหน้า
        </Link>
        <span className="text-label-lg">ปี {formatThaiYear(summary.year)}</span>
        <Link href={`/year?year=${summary.year + 1}`} aria-label="ปีถัดไป" className={yearLinkClass}>
          ถัดไป
        </Link>
      </nav>

      <section aria-label="ยอดรวมทั้งปี" className="flex flex-col gap-3 bg-paper px-4 py-4">
        <h2 className="text-section-title">ยอดรวมทั้งปี</h2>
        <Totals totals={summary.total} />
      </section>

      <ol aria-label="รอบบัญชีของปี" className="flex flex-col gap-section">
        {summary.cycles.map((row) => (
          <li key={row.cycle.namedAfter} className="flex flex-col gap-3">
            <Link
              href={cyclePath('/', row.cycle.start)}
              className="flex flex-col border-t-3 border-ink pt-2 outline-none focus-visible:outline-2 focus-visible:outline-ink"
            >
              <span className="text-section-title">{formatCycleName(row.cycle.namedAfter)}</span>
              <span className="text-caption text-ink-2">{formatDateRange(row.cycle.start, row.cycle.end)}</span>
            </Link>
            <Totals totals={row} />
          </li>
        ))}
      </ol>
    </>
  );
}

function Totals({ totals }: { totals: YearTotals }) {
  const overspent = totals.balanceSatang < 0;

  return (
    <>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
        <Figure label="รายรับ" value={formatBaht(totals.incomeSatang)} />
        <Figure label="รายจ่าย" value={formatBaht(totals.expenseSatang)} />
        <Figure label="คงเหลือ" value={formatSignedBaht(totals.balanceSatang)} over={overspent} />
        <Figure
          label="อัตราการออม"
          value={totals.savingsRateBasisPoints === null ? 'ไม่มีข้อมูล' : formatPercent(totals.savingsRateBasisPoints)}
          over={overspent}
        />
      </dl>
      {totals.expenseByCategory.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-label outline-none focus-visible:outline-2 focus-visible:outline-ink">
            รายจ่ายตามหมวด
          </summary>
          <dl className="flex flex-col">
            {totals.expenseByCategory.map((line) => (
              <div key={line.category.id} className="flex items-baseline justify-between gap-3 border-b border-line py-2">
                <dt className="min-w-0 text-body wrap-break-word">{line.category.name}</dt>
                <dd className="shrink-0 text-figure-sm tabular-nums">{formatBaht(line.expenseSatang)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </>
  );
}

function Figure({ label, value, over }: { label: string; value: string; over?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-caption text-ink-2">{label}</dt>
      <dd className={`text-figure-sm tabular-nums wrap-anywhere ${over ? 'text-over' : ''}`}>{value}</dd>
    </div>
  );
}
