import type { Metadata } from 'next';
import Link from 'next/link';
import { CycleSwitcher, cyclePath, cycleQuery } from '@/components/cycle-switcher';
import { ScreenTitle, Section } from '@/components/page-parts';
import { apiGet, type ChangeSincePrevious, type CycleSummary } from '@/lib/api';
import { formatBaht, formatPercent, formatShortThaiDate, formatSignedBaht } from '@/lib/format';

export const metadata: Metadata = { title: 'หน้าหลัก' };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ cycle?: string }> }) {
  const { cycle: dateInCycle } = await searchParams;
  const result = await apiGet<CycleSummary>('/cycle-summary' + cycleQuery(dateInCycle));

  return (
    <>
      <ScreenTitle>หน้าหลัก</ScreenTitle>
      {result.ok ? (
        <Summary summary={result.data} />
      ) : (
        <p role="alert" className="text-body text-over">
          {result.message}
        </p>
      )}
    </>
  );
}

function Summary({ summary }: { summary: CycleSummary }) {
  const overspent = summary.balanceSatang < 0;

  return (
    <>
      <CycleSwitcher cycle={summary.cycle} page="/" />

      <section aria-label="คงเหลือ" className="flex flex-col gap-1 bg-paper px-4 py-4">
        <span className="text-label">คงเหลือ</span>
        <span className={`text-hero tabular-nums wrap-anywhere ${overspent ? 'text-over' : ''}`}>
          {formatSignedBaht(summary.balanceSatang)}
        </span>
        <span className="text-caption text-ink-2">
          {summary.savingsRateBasisPoints === null
            ? 'อัตราการออม: ไม่มีข้อมูล เพราะรอบนี้ยังไม่มีรายรับ'
            : `อัตราการออม ${formatPercent(summary.savingsRateBasisPoints)}`}
        </span>
      </section>

      <dl className="grid grid-cols-2 gap-1">
        <Figure label="รายรับ" value={formatBaht(summary.incomeSatang)} />
        <Figure label="รายจ่าย" value={formatBaht(summary.expenseSatang)} />
        <Figure
          label="รายจ่ายเฉลี่ยต่อวัน"
          value={
            summary.averageDailyExpenseSatang === null ? 'ไม่มีข้อมูล' : formatBaht(summary.averageDailyExpenseSatang)
          }
          note={summary.daysCounted > 0 ? `จาก ${summary.daysCounted} วัน` : 'รอบนี้ยังไม่เริ่ม'}
        />
        <Figure label="จำนวนรายการ" value={`${summary.entryCount} รายการ`} note="ทุกประเภทรายการ" />
      </dl>

      <Section title="เทียบกับรอบบัญชีก่อนหน้า">
        {summary.comparedWithPrevious ? (
          <dl className="flex flex-col">
            <Line label="รายรับ" value={changeLabel(summary.comparedWithPrevious.income)} />
            <Line label="รายจ่าย" value={changeLabel(summary.comparedWithPrevious.expense)} />
          </dl>
        ) : (
          <p className="text-body text-ink-2">ไม่มีข้อมูล เพราะรอบบัญชีก่อนหน้าไม่มีรายรับและรายจ่าย</p>
        )}
      </Section>

      <Section title="รายจ่ายรายคน">
        <dl className="flex flex-col">
          {summary.expenseByMember.map((row) => (
            <Line
              key={row.member.id}
              label={row.member.displayName}
              value={formatBaht(row.expenseSatang)}
              note={partLabel(row.partOfExpensesBasisPoints)}
            />
          ))}
        </dl>
      </Section>

      <Section title="รายจ่ายตามหมวด">
        {summary.expenseByCategory.length === 0 ? (
          <p className="text-body text-ink-2">รอบบัญชีนี้ยังไม่มีรายจ่าย</p>
        ) : (
          <dl className="flex flex-col">
            {summary.expenseByCategory.map((row) => (
              <Line
                key={row.category.id}
                label={row.category.name}
                value={formatBaht(row.expenseSatang)}
                note={partLabel(row.partOfExpensesBasisPoints)}
              />
            ))}
          </dl>
        )}
      </Section>

      <Section title="รายจ่ายสูงสุดห้าอันดับ">
        {summary.largestExpenses.length === 0 ? (
          <p className="text-body text-ink-2">รอบบัญชีนี้ยังไม่มีรายจ่าย</p>
        ) : (
          <ol className="flex flex-col">
            {summary.largestExpenses.map((entry, index) => (
              <li key={entry.id} className="border-b border-line">
                <Link
                  href={`/entries/${entry.id}`}
                  className="flex items-baseline justify-between gap-3 py-3 outline-none focus-visible:outline-2 focus-visible:outline-ink"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-body">
                      {index + 1}. {entry.title}
                    </span>
                    <span className="text-caption text-ink-2">
                      {[entry.category?.name, formatShortThaiDate(entry.date)].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="shrink-0 text-figure-sm tabular-nums">{formatBaht(entry.totalSatang)}</span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Section>

      <Section title="ให้ยืมและรับคืน">
        <dl className="flex flex-col">
          <Line label="ให้ยืม" value={formatBaht(summary.loanOutSatang)} />
          <Line label="รับคืน" value={formatBaht(summary.loanRepaymentSatang)} />
        </dl>
        <p className="text-caption text-ink-2">ไม่นับรวมในรายรับ รายจ่าย คงเหลือ และอัตราการออม</p>
      </Section>

      <Link
        href={cyclePath('/entries', summary.cycle.start)}
        className="flex min-h-11 items-center justify-center text-label ring-1 ring-line ring-inset outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        ดูรายการของรอบนี้
      </Link>
    </>
  );
}

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-3 py-3 ring-1 ring-line ring-inset">
      <dt className="text-caption text-ink-2">{label}</dt>
      <dd className="text-figure-sm tabular-nums wrap-break-word">{value}</dd>
      {note && <dd className="text-caption text-ink-2">{note}</dd>}
    </div>
  );
}

function changeLabel(change: ChangeSincePrevious): string {
  if (change.changeSatang === 0) return 'เท่าเดิม';
  const direction = change.changeSatang > 0 ? 'เพิ่มขึ้น' : 'ลดลง';
  const amount = formatBaht(Math.abs(change.changeSatang));
  if (change.changeBasisPoints === null) return `${direction} ${amount}`;
  return `${direction} ${amount} (${formatPercent(Math.abs(change.changeBasisPoints))})`;
}

function partLabel(basisPoints: number | null): string | undefined {
  return basisPoints === null ? undefined : `${formatPercent(basisPoints)} ของรายจ่าย`;
}

function Line({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line py-3">
      <dt className="min-w-0 text-body wrap-break-word">{label}</dt>
      <dd className="flex shrink-0 flex-col items-end">
        <span className="text-figure-sm tabular-nums">{value}</span>
        {note && <span className="text-caption text-ink-2">{note}</span>}
      </dd>
    </div>
  );
}
