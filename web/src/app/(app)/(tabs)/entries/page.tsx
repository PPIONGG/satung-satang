import type { Metadata } from 'next';
import Link from 'next/link';
import { CycleSwitcher, cycleQuery } from '@/components/cycle-switcher';
import { MemberMark } from '@/components/member-mark';
import { cardClass, ScreenTitle, Section, tileClass } from '@/components/page-parts';
import { apiGet, type Cycle, type CycleSummary, type Entry, type EntryType, type HouseholdMember } from '@/lib/api';
import { dayExpenseOf } from '@/lib/daily-expense-bars';
import { ownerIdsOf } from '@/lib/entry-owners';
import { ownershipLabel } from '@/lib/entry-ownership';
import { entryKindLabel, entryTypeLabel } from '@/lib/entry-types';
import { formatBaht, formatDayHeading } from '@/lib/format';
import { householdOf, memberSlotOf } from '@/lib/member-slot';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'รายการ' };

function groupByDay(entries: Entry[]): { date: string; entries: Entry[] }[] {
  const days: { date: string; entries: Entry[] }[] = [];
  for (const entry of entries) {
    const lastDay = days.at(-1);
    if (lastDay?.date === entry.date) lastDay.entries.push(entry);
    else days.push({ date: entry.date, entries: [entry] });
  }
  return days;
}

export default async function EntriesPage({
  searchParams,
}: {
  searchParams: Promise<{ recorded?: string; cycle?: string }>;
}) {
  const { recorded, cycle: dateInCycle } = await searchParams;
  const query = cycleQuery(dateInCycle);
  const [result, summary] = await Promise.all([
    apiGet<{ cycle: Cycle; entries: Entry[] }>('/entries' + query),
    apiGet<CycleSummary>('/cycle-summary' + query),
  ]);
  const recordedEntry = result.ok ? result.data.entries.find((entry) => entry.id === recorded) : undefined;
  const household = summary.ok ? householdOf(summary.data) : [];

  return (
    <>
      <ScreenTitle>รายการ</ScreenTitle>
      {recordedEntry && (
        <p role="status" className="rounded-card bg-primary-soft px-5 py-3 text-body">
          บันทึก “{recordedEntry.title}” {formatBaht(recordedEntry.totalSatang)} แล้ว
        </p>
      )}
      {!result.ok ? (
        <p role="alert" className="text-body text-over">
          {result.message}
        </p>
      ) : (
        <>
          <CycleSwitcher cycle={result.data.cycle} page="/entries" />
          <div className="grid items-start gap-section lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="lg:sticky lg:top-section lg:order-2">
              {summary.ok ? (
                <TypeSummary summary={summary.data} />
              ) : (
                <p role="alert" className="text-body text-over">
                  {summary.message}
                </p>
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-section">
              {result.data.entries.length === 0 ? (
                <p className={cn(cardClass, 'p-5 text-body text-ink-2')}>
                  รอบบัญชีนี้ยังไม่มีรายการ แตะปุ่ม + เพื่อบันทึกรายการ
                </p>
              ) : (
                groupByDay(result.data.entries).map((day) => (
                  <section key={day.date} className={cn(cardClass, 'flex flex-col p-4 sm:p-5')}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <h2 className="text-section-title">{formatDayHeading(day.date)}</h2>
                      {summary.ok && (
                        <span className="text-caption text-ink-2">
                          รายจ่าย{' '}
                          <span className="money text-figure-sm text-ink">
                            {formatBaht(dayExpenseOf(summary.data.dailyExpenses, day.date))}
                          </span>
                        </span>
                      )}
                    </div>
                    <ul className="flex flex-col">
                      {day.entries.map((entry) => (
                        <EntryRow key={entry.id} entry={entry} justRecorded={entry.id === recorded} household={household} />
                      ))}
                    </ul>
                  </section>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}

const SUMMARY_ORDER: { type: EntryType; total: (summary: CycleSummary) => number }[] = [
  { type: 'INCOME', total: (summary) => summary.incomeSatang },
  { type: 'EXPENSE', total: (summary) => summary.expenseSatang },
  { type: 'LOAN_OUT', total: (summary) => summary.loanOutSatang },
  { type: 'LOAN_REPAYMENT', total: (summary) => summary.loanRepaymentSatang },
];

function TypeSummary({ summary }: { summary: CycleSummary }) {
  return (
    <Section
      title={
        <>
          สรุปรอบนี้ <span className="text-body font-normal text-ink-2">{summary.entryCount} รายการ</span>
        </>
      }
    >
      <dl className="grid grid-cols-2 gap-2">
        {SUMMARY_ORDER.map(({ type, total }) => (
          <div key={type} className={cn(tileClass, 'flex min-w-0 flex-col px-3 py-2')}>
            <dt className="text-caption text-ink-2">
              {entryTypeLabel(type)} · {summary.entryCountByType[type]} รายการ
            </dt>
            <dd className="money text-figure-sm wrap-break-word">{formatBaht(total(summary))}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function EntryRow({ entry, justRecorded, household }: { entry: Entry; justRecorded: boolean; household: HouseholdMember[] }) {
  return (
    <li className="border-b border-line last:border-b-0">
      <Link href={`/entries/${entry.id}`} className="flex items-start justify-between gap-3 py-3 hover:bg-paper">
        <div className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-body">{entry.title}</span>
            {justRecorded && (
              <span className="shrink-0 rounded-full bg-primary-soft px-2 text-caption font-semibold text-ink">เพิ่งบันทึก</span>
            )}
          </span>
          <span className="text-caption text-ink-2">{entryKindLabel(entry)}</span>
          <span className="flex items-center gap-1.5 text-caption text-ink-2">
            {ownerIdsOf(entry).map((memberId) => (
              <MemberMark key={memberId} slot={memberSlotOf(household, memberId)} className="size-2.5" />
            ))}
            {ownershipLabel(entry)}
          </span>
          {entry.note && <span className="text-caption wrap-break-word text-ink-2">{entry.note}</span>}
        </div>
        <span className="money shrink-0 text-figure-sm">{formatBaht(entry.totalSatang)}</span>
      </Link>
    </li>
  );
}
