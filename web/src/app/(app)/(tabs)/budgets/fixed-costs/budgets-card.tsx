import Link from 'next/link';
import { MemberMark } from '@/components/member-mark';
import { cardClass } from '@/components/page-parts';
import type { FixedCostsBudget, RecurringEntry } from '@/lib/api';
import { BUDGET_SCOPE_LABELS, recurringEntriesOverBudgetNotesOf } from '@/lib/fixed-costs';
import { formatBaht } from '@/lib/format';
import { cn } from '@/lib/utils';

export function BudgetsCard({ budgets, rowOf }: { budgets: FixedCostsBudget[]; rowOf: (recurringEntry: RecurringEntry) => React.ReactNode }) {
  return (
    <section aria-labelledby="fixed-costs-budgets-title" className={cn(cardClass, 'flex min-w-0 flex-col gap-3 p-4 sm:p-5')}>
      <div className="flex flex-col gap-1">
        <h2 id="fixed-costs-budgets-title" className="text-section-title">
          งบที่ตั้งไว้
        </h2>
        <p className="text-caption text-ink-2">
          งบของรอบบัญชีนี้ ตั้งและแก้ได้ที่
          <Link href="/budgets" className="underline underline-offset-4">
            หน้างบ
          </Link>
        </p>
      </div>
      {budgets.length === 0 ? (
        <p className="text-body text-ink-2">ยังไม่ได้ตั้งงบในรอบบัญชีนี้</p>
      ) : (
        <ul className="flex flex-col">
          {budgets.map((budget) => (
            <li key={budget.category.id} className="flex flex-col gap-2 border-b border-line py-3 last:border-b-0">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="min-w-0 text-body font-semibold wrap-anywhere">{budget.category.name}</h3>
                <span className="money shrink-0 text-figure-sm">{formatBaht(budget.budgetSatang)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption">
                <span className="text-ink-2">{BUDGET_SCOPE_LABELS[budget.scope]}</span>
                {budget.members.map(({ member, budgetSatang }) => (
                  <span key={member.id} className="flex items-center gap-2">
                    <MemberMark slot={member.slot} />
                    <span className="sr-only">{member.displayName}</span>
                    <span className="money">{formatBaht(budgetSatang)}</span>
                  </span>
                ))}
              </div>
              {recurringEntriesOverBudgetNotesOf(budget).map((note) => (
                <p key={note} className="text-label font-semibold text-over">
                  {note}
                </p>
              ))}
              {budget.recurringEntries.length > 0 && (
                <div className="flex flex-col rounded-tile bg-paper px-4 pt-3">
                  <p className="text-caption text-ink-2">รายการประจำในหมวดนี้ เป็นส่วนหนึ่งของงบ</p>
                  <ul aria-label={`รายการประจำในงบ${budget.category.name}`} className="flex flex-col">
                    {budget.recurringEntries.map(rowOf)}
                  </ul>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
