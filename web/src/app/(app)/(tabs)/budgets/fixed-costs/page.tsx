import type { Metadata } from 'next';
import Link from 'next/link';
import { MemberMark } from '@/components/member-mark';
import { ScreenTitle } from '@/components/page-parts';
import { apiGet, type FixedCosts, type FixedCostsOfMember } from '@/lib/api';
import { plannedLeftoverOf } from '@/lib/fixed-costs';
import { formatBaht } from '@/lib/format';
import { cn } from '@/lib/utils';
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
          <PlannedLeftovers members={plan.data.members} />
          <RecurringEntriesCard
            budgets={plan.data.budgets}
            recurringEntries={plan.data.recurringEntries}
            recurringIncomes={plan.data.recurringIncomes}
            members={plan.data.members.map(({ member }) => member)}
          />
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

function PlannedLeftovers({ members }: { members: FixedCostsOfMember[] }) {
  return (
    <section aria-labelledby="planned-leftover-title" className="flex min-w-0 flex-col gap-3">
      <h2 id="planned-leftover-title" className="text-label text-ink-2">
        เหลือตามแผนของแต่ละคน
      </h2>
      <ul className="flex flex-col border-t border-line">
        {members.map((memberPlan) => {
          const leftover = plannedLeftoverOf(memberPlan);
          return (
            <li key={memberPlan.member.id} className="flex flex-col gap-1 border-b border-line py-3">
              <span className="flex min-w-0 items-center gap-2 text-body">
                <MemberMark slot={memberPlan.member.slot} />
                <span className="min-w-0 truncate">{memberPlan.member.displayName}</span>
              </span>
              {leftover === null ? (
                <span className="text-caption text-ink-2">ยังไม่มีรายรับประจำที่ใช้อยู่ เพิ่มรายรับประจำของคนนี้เพื่อดูเหลือตามแผน</span>
              ) : (
                <>
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className={cn('text-caption', leftover.over ? 'font-semibold text-over' : 'text-ink-2')}>{leftover.label}</span>
                    <span className={cn('money text-figure-md wrap-anywhere', leftover.over && 'text-over')}>{leftover.amount}</span>
                  </span>
                  <span className="text-caption text-ink-2">
                    รายรับประจำ <span className="money">{formatBaht(memberPlan.recurringIncomeSatang)}</span> หักค่าใช้จ่ายคงที่{' '}
                    <span className="money">{formatBaht(memberPlan.fixedCostsSatang)}</span>
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
