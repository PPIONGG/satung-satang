import type { Metadata } from 'next';
import Link from 'next/link';
import { MemberMark } from '@/components/member-mark';
import { cardClass, ScreenTitle } from '@/components/page-parts';
import { apiGet, type FixedCosts, type RecurringEntry } from '@/lib/api';
import { splitSummaryOf } from '@/lib/fixed-costs';
import { formatBaht } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AddRecurringEntryButton } from './add-recurring-entry-button';

export const metadata: Metadata = { title: 'ค่าใช้จ่ายคงที่' };

export default async function FixedCostsPage() {
  const plan = await apiGet<FixedCosts>('/fixed-costs');

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link href="/budgets" className="flex min-h-11 items-center gap-1 self-start text-label text-ink-2 underline-offset-4 hover:underline">
          <span aria-hidden="true">‹</span>
          งบ
        </Link>
        <ScreenTitle>ค่าใช้จ่ายคงที่</ScreenTitle>
      </div>
      {plan.ok ? (
        <>
          <HouseholdPlan plan={plan.data} />
          <RecurringEntries recurringEntries={plan.data.recurringEntries} />
        </>
      ) : (
        <p role="alert" className="text-body text-over">
          {plan.message}
        </p>
      )}
    </>
  );
}

function HouseholdPlan({ plan }: { plan: FixedCosts }) {
  return (
    <section aria-labelledby="household-plan-title" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="household-plan-title" className="text-label text-ink-2">
          บ้านต้องจ่ายรอบบัญชีละ
        </h2>
        <p className="money text-display wrap-anywhere">{formatBaht(plan.household.fixedCostsSatang)}</p>
      </div>
      <dl className="flex flex-col border-t border-line">
        {plan.members.map(({ member, fixedCostsSatang }) => (
          <div key={member.id} className="flex items-baseline justify-between gap-3 border-b border-line py-3">
            <dt className="flex min-w-0 items-center gap-2 text-body">
              <MemberMark slot={member.slot} />
              <span className="min-w-0 truncate">{member.displayName}</span>
            </dt>
            <dd className="money shrink-0 text-figure-md">{formatBaht(fixedCostsSatang)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function RecurringEntries({ recurringEntries }: { recurringEntries: RecurringEntry[] }) {
  return (
    <section aria-labelledby="recurring-entries-title" className={cn(cardClass, 'flex min-w-0 flex-col gap-3 p-4 sm:p-5')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="recurring-entries-title" className="text-section-title">
          รายการประจำ
        </h2>
        <AddRecurringEntryButton />
      </div>
      {recurringEntries.length === 0 ? (
        <p className="text-body text-ink-2">
          ยังไม่มีรายการประจำ เพิ่มรายจ่ายที่เกิดซ้ำทุกรอบบัญชี เช่น ค่าที่พักหรือค่าบริการรายเดือน เพื่อดูว่ารอบหนึ่งบ้านต้องจ่ายเท่าไร
        </p>
      ) : (
        <ul className="flex flex-col">
          {recurringEntries.map((recurringEntry) => (
            <li key={recurringEntry.id} className="flex flex-col gap-1 border-b border-line py-3 last:border-b-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 text-body font-semibold wrap-anywhere">{recurringEntry.title}</span>
                <span className="money shrink-0 text-figure-sm">{formatBaht(recurringEntry.totalSatang)}</span>
              </div>
              <p className="text-caption text-ink-2">
                {recurringEntry.category.name} · {splitSummaryOf(recurringEntry)}
              </p>
              {recurringEntry.shares.length > 1 && (
                <ul aria-label={`ส่วนแบ่งของ${recurringEntry.title}`} className="flex flex-wrap gap-x-4 gap-y-1">
                  {recurringEntry.shares.map((share) => (
                    <li key={share.member.id} className="flex items-center gap-2 text-caption">
                      <MemberMark slot={share.member.slot} />
                      <span className="sr-only">{share.member.displayName}</span>
                      <span className="money">{formatBaht(share.amountSatang)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
