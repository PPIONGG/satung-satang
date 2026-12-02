import type { Metadata } from 'next';
import Link from 'next/link';
import { cyclePath } from '@/components/cycle-switcher';
import { cardClass, ScreenTitle, secondaryButtonClass, Section } from '@/components/page-parts';
import { apiGet, type YearSummary, type YearTotals } from '@/lib/api';
import {
  formatBaht,
  formatCycleName,
  formatDateRange,
  formatPercent,
  formatShortCycleName,
  formatSignedBaht,
  formatThaiYear,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { YearCharts } from './year-charts';

export const metadata: Metadata = { title: 'สรุปทั้งปี' };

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
          <Link href="/year" className={secondaryButtonClass}>
            กลับไปปีปัจจุบัน
          </Link>
        </>
      )}
    </>
  );
}

type YearCycle = YearSummary['cycles'][number];

function Year({ summary }: { summary: YearSummary }) {
  return (
    <>
      <nav aria-label="ปี" className="flex items-center justify-between gap-2">
        <Link href={`/year?year=${summary.year - 1}`} aria-label="ปีก่อนหน้า" className={secondaryButtonClass}>
          ก่อนหน้า
        </Link>
        <span className="text-label-lg">ปี {formatThaiYear(summary.year)}</span>
        <Link href={`/year?year=${summary.year + 1}`} aria-label="ปีถัดไป" className={secondaryButtonClass}>
          ถัดไป
        </Link>
      </nav>

      <section aria-label="ยอดรวมทั้งปี" className={cn(cardClass, 'flex flex-col gap-3 p-5')}>
        <h2 className="text-section-title">ยอดรวมทั้งปี</h2>
        <YearFigures totals={summary.total} />
      </section>

      <Section title="รายรับ รายจ่าย และอัตราการออม">
        <YearCharts cycles={summary.cycles} />
      </Section>

      <Section title="รายรอบบัญชี">
        <CycleTable summary={summary} />
      </Section>
    </>
  );
}

function YearFigures({ totals }: { totals: YearTotals }) {
  const overspent = totals.balanceSatang < 0;

  return (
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
  );
}

function Figure({ label, value, over }: { label: string; value: string; over?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-caption text-ink-2">{label}</dt>
      <dd className={cn('money text-figure-sm wrap-anywhere', over ? 'text-over' : '')}>{value}</dd>
    </div>
  );
}

const stickyColumnClass = 'sticky left-0 z-10 bg-card';
const rowHeaderClass = cn(stickyColumnClass, 'py-2 pr-3 text-left text-body font-normal');
const amountCellClass = 'money px-3 py-2 text-right text-body whitespace-nowrap';
const yearCellClass = cn(amountCellClass, 'border-l border-line font-semibold');

function CycleTable({ summary }: { summary: YearSummary }) {
  const columns: { key: string; totals: YearTotals; isYear: boolean }[] = [
    ...summary.cycles.map((row) => ({ key: row.cycle.namedAfter, totals: row, isYear: false })),
    { key: 'year', totals: summary.total, isYear: true },
  ];
  const cellClass = (isYear: boolean) => (isYear ? yearCellClass : amountCellClass);
  const overClass = (totals: YearTotals) => (totals.balanceSatang < 0 ? 'text-over' : '');
  const figureRows: { label: string; cell: (totals: YearTotals) => React.ReactNode }[] = [
    { label: 'รายรับ', cell: (totals) => formatBaht(totals.incomeSatang) },
    { label: 'รายจ่าย', cell: (totals) => formatBaht(totals.expenseSatang) },
    {
      label: 'คงเหลือ',
      cell: (totals) => (
        <span className={overClass(totals)}>{formatSignedBaht(totals.balanceSatang)}</span>
      ),
    },
    {
      label: 'อัตราการออม',
      cell: (totals) =>
        totals.savingsRateBasisPoints === null ? (
          <NoFigure spoken="ไม่มีข้อมูล" />
        ) : (
          <span className={overClass(totals)}>{formatPercent(totals.savingsRateBasisPoints)}</span>
        ),
    },
  ];

  return (
    <div
      role="region"
      aria-label="ตารางรายรอบบัญชี เลื่อนแนวนอนได้"
      tabIndex={0}
      className="relative overflow-x-auto"
    >
      <table className="border-collapse">
        <caption className="sr-only">ยอดของแต่ละรอบบัญชีในปี {formatThaiYear(summary.year)} และรายจ่ายตามหมวด</caption>
        <thead>
          <tr className="border-b-2 border-line">
            <th scope="col" className={stickyColumnClass}>
              <span className="sr-only">รายการ</span>
            </th>
            {summary.cycles.map((row) => (
              <CycleHeader key={row.cycle.namedAfter} yearCycle={row} />
            ))}
            <th scope="col" className={cn(yearCellClass, 'text-label')}>
              ทั้งปี
            </th>
          </tr>
        </thead>
        <tbody>
          {figureRows.map((figure) => (
            <tr key={figure.label} className="border-b border-line">
              <th scope="row" className={cn(rowHeaderClass, 'whitespace-nowrap')}>
                {figure.label}
              </th>
              {columns.map((column) => (
                <td key={column.key} className={cellClass(column.isYear)}>
                  {figure.cell(column.totals)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {summary.total.expenseByCategory.length > 0 && (
          <tbody>
            <tr>
              <th
                scope="rowgroup"
                colSpan={columns.length + 1}
                className="pt-5 pb-1 text-left text-label font-normal text-ink-2"
              >
                <span className="sticky left-0">รายจ่ายตามหมวด</span>
              </th>
            </tr>
            {summary.total.expenseByCategory.map(({ category }) => (
              <tr key={category.id} className="border-b border-line">
                <th scope="row" className={cn(rowHeaderClass, 'min-w-28 max-w-36 wrap-break-word')}>
                  {category.name}
                </th>
                {columns.map((column) => {
                  const expenseSatang = expenseOf(column.totals, category.id);
                  return (
                    <td key={column.key} className={cellClass(column.isYear)}>
                      {expenseSatang === 0 ? <NoFigure spoken="ไม่มี" /> : formatBaht(expenseSatang)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        )}
      </table>
    </div>
  );
}

function CycleHeader({ yearCycle: { cycle } }: { yearCycle: YearCycle }) {
  return (
    <th scope="col" className="p-0 text-right">
      <Link
        href={cyclePath('/', cycle.start)}
        className="flex min-h-11 items-center justify-end px-3 text-label whitespace-nowrap underline-offset-4 hover:underline"
      >
        {formatShortCycleName(cycle.namedAfter)}
        <span className="sr-only">
          {' '}
          {formatCycleName(cycle.namedAfter)} {formatDateRange(cycle.start, cycle.end)}
        </span>
      </Link>
    </th>
  );
}

function NoFigure({ spoken }: { spoken: string }) {
  return (
    <>
      <span aria-hidden="true" className="text-ink-2">
        –
      </span>
      <span className="sr-only">{spoken}</span>
    </>
  );
}

function expenseOf(totals: YearTotals, categoryId: string): number {
  return totals.expenseByCategory.find((line) => line.category.id === categoryId)?.expenseSatang ?? 0;
}
