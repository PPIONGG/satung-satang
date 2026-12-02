import Link from 'next/link';
import { BudgetBar } from '@/components/charts/budget-bar';
import { LegendLine } from '@/components/charts/legend-line';
import { SegmentBar } from '@/components/charts/segment-bar';
import { ShareBar } from '@/components/charts/share-bar';
import { MemberMark } from '@/components/member-mark';
import { cardClass, liftsOnHover, Line, Section } from '@/components/page-parts';
import type { CycleSummary, MemberFoodBudget, MemberWithSlot } from '@/lib/api';
import { formatBaht, formatPercent, formatShortThaiDate } from '@/lib/format';
import { memberColours, memberSlotOf } from '@/lib/member-slot';
import { shareOfBasisPoints } from '@/lib/segments';
import { cn } from '@/lib/utils';

export function InlineFigure({ label, satang }: { label: string; satang: number }) {
  return (
    <div className="flex items-baseline gap-2">
      <dt className="text-caption text-ink-2">{label}</dt>
      <dd className="money text-figure-sm">{formatBaht(satang)}</dd>
    </div>
  );
}

export function FoodBudgets({
  rows,
  household,
  href,
}: {
  rows: MemberFoodBudget[];
  household: MemberWithSlot[];
  href: string;
}) {
  return (
    <div className="flex flex-col gap-4">
      {rows.map((row) => {
        const slot = memberSlotOf(household, row.member.id);
        return (
          <div key={row.member.id} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="flex items-center gap-2 text-body">
                <MemberMark slot={slot} />
                {row.member.displayName}
              </span>
              <span className="money text-caption text-ink-2">
                ใช้ไป {formatBaht(row.spentSatang)}
                {row.budgetSatang !== null && ` จาก ${formatBaht(row.budgetSatang)}`}
              </span>
            </div>
            {row.budgetSatang === null ? (
              <Link href={href} className="text-caption text-ink underline">
                ยังไม่ได้ตั้งงบค่ากิน ไปตั้งงบ
              </Link>
            ) : (
              <BudgetBar
                description={`งบค่ากินของ${row.member.displayName}`}
                budgetSatang={row.budgetSatang}
                spentSatang={row.spentSatang}
                expectedSpentSatang={row.expectedSpentSatang ?? 0}
                colour={memberColours(slot).bar}
              />
            )}
          </div>
        );
      })}
      <LegendLine swatch="budget-line">เส้นบอกว่าถึงวันนี้ควรใช้ถึงไหน</LegendLine>
    </div>
  );
}

export function OverBudgetCategories({ categories, href }: { categories: CycleSummary['overBudgetCategories']; href: string }) {
  if (categories.length === 0) return null;
  return (
    <Link href={href} className={cn(cardClass, liftsOnHover, 'flex min-w-0 flex-col gap-1 border-over bg-over-soft p-4')}>
      <span className="flex items-baseline justify-between gap-x-3">
        <span className="text-label font-semibold text-over">หมวดที่เกินงบ</span>
        <span className="text-caption text-ink-2">ดูงบ ›</span>
      </span>
      <ul className="flex flex-col">
        {categories.map(({ category, overBudgetSatang }) => (
          <li key={category.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="min-w-0 text-body">{category.name}</span>
            <span className="money text-label font-semibold text-over">เกินงบ {formatBaht(overBudgetSatang)}</span>
          </li>
        ))}
      </ul>
    </Link>
  );
}

export function ExpenseByMember({ summary, household }: { summary: CycleSummary; household: MemberWithSlot[] }) {
  return (
    <Section title="รายจ่ายรายคน">
      {summary.expenseSatang > 0 && (
        <SegmentBar
          title="สัดส่วนรายจ่ายรายคน"
          segments={summary.expenseByMember.map((row) => {
            const slot = memberSlotOf(household, row.member.id);
            const colours = memberColours(slot);
            return {
              label: row.member.displayName,
              value: row.expenseSatang,
              percentText: row.partOfExpensesBasisPoints === null ? '' : formatPercent(row.partOfExpensesBasisPoints),
              colour: colours.fill,
              textColour: colours.onFill,
              marker: <MemberMark slot={slot} />,
            };
          })}
        />
      )}
      <dl className="flex flex-col">
        {summary.expenseByMember.map((row) => (
          <Line key={row.member.id} label={row.member.displayName} value={formatBaht(row.expenseSatang)} />
        ))}
      </dl>
    </Section>
  );
}

export function ExpenseByCategory({ summary }: { summary: CycleSummary }) {
  return (
    <Section title="รายจ่ายแยกตามหมวด">
      {summary.expenseByCategory.length === 0 ? (
        <p className="text-body text-ink-2">รอบบัญชีนี้ยังไม่มีรายจ่าย</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {summary.expenseByCategory.map((row) => (
            <li key={row.category.id} className="flex flex-col gap-1">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="min-w-0 text-body">{row.category.name}</span>
                <span className="flex items-baseline gap-2">
                  <span className="money text-figure-sm">{formatBaht(row.expenseSatang)}</span>
                  {row.partOfExpensesBasisPoints !== null && (
                    <span className="money text-caption text-ink-2">{formatPercent(row.partOfExpensesBasisPoints)}</span>
                  )}
                </span>
              </span>
              <ShareBar share={shareOfBasisPoints(row.partOfExpensesBasisPoints)} colour="category-bar" />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function LargestExpenses({ summary }: { summary: CycleSummary }) {
  return (
    <Section title="รายจ่ายสูงสุด 5 อันดับ">
      {summary.largestExpenses.length === 0 ? (
        <p className="text-body text-ink-2">รอบบัญชีนี้ยังไม่มีรายจ่าย</p>
      ) : (
        <ol className="flex flex-col">
          {summary.largestExpenses.map((entry, index) => (
            <li key={entry.id} className="border-b border-line last:border-b-0">
              <Link
                href={`/entries/${entry.id}`}
                className="flex items-baseline justify-between gap-3 py-3 hover:bg-paper"
              >
                <span className="flex min-w-0 items-baseline gap-3">
                  <span className="money text-caption text-ink-2">{index + 1}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-body">{entry.title}</span>
                    <span className="text-caption text-ink-2">
                      {[entry.category?.name, formatShortThaiDate(entry.date)].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </span>
                <span className="money shrink-0 text-figure-sm">{formatBaht(entry.totalSatang)}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
