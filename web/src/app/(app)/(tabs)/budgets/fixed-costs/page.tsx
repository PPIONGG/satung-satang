import type { Metadata } from 'next';
import Link from 'next/link';
import { MemberMark } from '@/components/member-mark';
import { ScreenTitle } from '@/components/page-parts';
import { apiGet, type FixedCosts } from '@/lib/api';
import { formatBaht } from '@/lib/format';
import { RecurringEntriesCard } from './recurring-entries-card';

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
          <RecurringEntriesCard budgets={plan.data.budgets} recurringEntries={plan.data.recurringEntries} />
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
