import type { Metadata } from 'next';
import Link from 'next/link';
import { CycleSwitcher, cyclePath, cycleQuery } from '@/components/cycle-switcher';
import { MemberMark } from '@/components/member-mark';
import { cardClass, liftsOnHover, Line, ScreenTitle, secondaryButtonClass, Section, tileClass } from '@/components/page-parts';
import { Pig } from '@/components/pig';
import type { ApiResult } from '@/lib/api-result';
import {
  apiGet,
  type ChangeSincePrevious,
  type CycleSummary,
  type Entry,
  type FoodBudget,
  type MemberFoodBudget,
} from '@/lib/api';
import { type CalendarDate, formatBaht, formatDayHeading, formatPercent } from '@/lib/format';
import { householdOf, type MemberSlot, memberSlotOf } from '@/lib/member-slot';
import { pigMood } from '@/lib/pig-mood';
import { todaysEntriesOf } from '@/lib/todays-entries';
import { todayAgainstAllowance } from '@/lib/todays-food';
import { cn } from '@/lib/utils';
import { ExpenseByCategory, ExpenseByMember, FoodBudgets, InlineFigure, LargestExpenses, OverBudgetCategories } from './cycle-sections';
import { DailyExpenseChart } from './daily-expense-chart';
import { TodaysEntriesTabs } from './todays-entries-tabs';

export const metadata: Metadata = { title: 'หน้าหลัก' };

interface TodayData {
  date: CalendarDate;
  foodBudget: FoodBudget;
  entries: Entry[];
}

type TodayResult = { ok: true; data: TodayData } | { ok: false; message: string };

type EntriesResult = ApiResult<{ entries: Entry[] }>;

function todayFrom(
  today: CalendarDate | null,
  foodBudget: ApiResult<FoodBudget>,
  entries: EntriesResult | null,
): TodayResult | null {
  if (today === null || entries === null) return null;
  if (!foodBudget.ok) return { ok: false, message: foodBudget.message };
  if (!entries.ok) return { ok: false, message: entries.message };
  return { ok: true, data: { date: today, foodBudget: foodBudget.data, entries: entries.data.entries } };
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ cycle?: string }> }) {
  const { cycle: dateInCycle } = await searchParams;
  const result = await apiGet<CycleSummary>('/cycle-summary' + cycleQuery(dateInCycle));
  if (!result.ok) {
    return (
      <>
        <ScreenTitle>หน้าหลัก</ScreenTitle>
        <p role="alert" className="text-body text-over">
          {result.message}
        </p>
      </>
    );
  }
  const query = cycleQuery(result.data.cycle.start);
  const [foodBudget, entries] = await Promise.all([
    apiGet<FoodBudget>('/food-budget' + query),
    result.data.today === null ? null : apiGet<{ entries: Entry[] }>('/entries' + query),
  ]);
  const today = todayFrom(result.data.today, foodBudget, entries);

  return (
    <>
      <ScreenTitle>หน้าหลัก</ScreenTitle>
      <Summary summary={result.data} today={today} foodBudget={foodBudget} />
    </>
  );
}

function PigAndBalance({ summary }: { summary: CycleSummary }) {
  const overspent = summary.balanceSatang < 0;
  const { mood, message } = pigMood(summary.savingsRateBasisPoints);

  return (
    <section
      aria-label={overspent ? 'ใช้เกินรายรับของรอบ' : 'คงเหลือ'}
      className={cn(cardClass, 'flex flex-col items-center gap-4 p-5 text-center sm:flex-row sm:gap-6 sm:text-left')}
    >
      <Pig mood={mood} className="w-28 sm:w-[200px]" />
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-label">{overspent ? 'ใช้เกินรายรับของรอบ' : 'คงเหลือ'}</span>
        <span className={cn('money text-hero wrap-anywhere', overspent && 'text-over')}>
          {formatBaht(Math.abs(summary.balanceSatang))}
        </span>
        <span className="text-body">{message}</span>
        {mood !== 'glad' && (
          <span className="text-caption text-ink-2">
            {summary.savingsRateBasisPoints === null
              ? 'อัตราการออม: ไม่มีข้อมูล เพราะรอบนี้ยังไม่มีรายรับ'
              : `อัตราการออม ${formatPercent(summary.savingsRateBasisPoints)}`}
          </span>
        )}
        <dl className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-1 sm:justify-start">
          <InlineFigure label="รายรับ" satang={summary.incomeSatang} />
          <InlineFigure label="รายจ่าย" satang={summary.expenseSatang} />
        </dl>
      </div>
    </section>
  );
}

function TodaysFood({ row, slot, href }: { row: MemberFoodBudget; slot: MemberSlot | null; href: string }) {
  const note = todayAgainstAllowance(row.todayAgainstRemainingDailyAllowanceSatang);

  return (
    <Link
      href={href}
      aria-label={`ค่ากินวันนี้ของ${row.member.displayName} ดูงบค่ากิน`}
      className={cn(cardClass, liftsOnHover, 'flex min-w-0 flex-col gap-1 p-4')}
    >
      <span className="flex items-center gap-2 text-label">
        <MemberMark slot={slot} />
        {row.member.displayName}
      </span>
      <span className={cn('money text-figure-lg wrap-break-word', note?.over && 'text-over')}>
        {formatBaht(row.spentTodaySatang ?? 0)}
      </span>
      {note === null ? (
        <span className="text-caption text-ink-2">ยังไม่ได้ตั้งงบค่ากิน</span>
      ) : (
        <>
          <span className={cn('text-caption', note.over ? 'font-semibold text-over' : 'text-ink-2')}>{note.text}</span>
          {row.remainingDailyAllowanceSatang !== null && (
            <span className="text-caption text-ink-2">ใช้ได้วันละ {formatBaht(row.remainingDailyAllowanceSatang)}</span>
          )}
        </>
      )}
    </Link>
  );
}

function Today({ today, cycleStart }: { today: TodayResult; cycleStart: CalendarDate }) {
  return (
    <section aria-labelledby="today-heading" className="flex flex-col gap-3">
      <h2 id="today-heading" className="text-section-title">
        วันนี้
        {today.ok && <span className="text-body font-normal text-ink-2"> {formatDayHeading(today.data.date)}</span>}
      </h2>
      {today.ok ? (
        <TodayParts today={today.data} cycleStart={cycleStart} />
      ) : (
        <p role="alert" className="text-body text-over">
          {today.message}
        </p>
      )}
    </section>
  );
}

function TodayParts({ today, cycleStart }: { today: TodayData; cycleStart: CalendarDate }) {
  const household = today.foodBudget.members.map((row) => row.member);
  const slotOf = (memberId: string) => memberSlotOf(household, memberId);

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {today.foodBudget.members.map((row) => (
          <TodaysFood
            key={row.member.id}
            row={row}
            slot={slotOf(row.member.id)}
            href={cyclePath('/budgets', cycleStart)}
          />
        ))}
      </div>
      {household.length > 0 && (
        <div className={cn(cardClass, 'p-4 sm:p-5')}>
          <TodaysEntriesTabs
            tabs={household.map((member) => ({
              member,
              slot: slotOf(member.id),
              entries: todaysEntriesOf(today.entries, member.id, today.date),
            }))}
          />
        </div>
      )}
    </>
  );
}

function Summary({
  summary,
  today,
  foodBudget,
}: {
  summary: CycleSummary;
  today: TodayResult | null;
  foodBudget: ApiResult<FoodBudget>;
}) {
  const household = householdOf(summary);

  return (
    <>
      <CycleSwitcher cycle={summary.cycle} page="/" />

      <PigAndBalance summary={summary} />

      {today && <Today today={today} cycleStart={summary.cycle.start} />}

      <Section title="รายจ่ายรายวัน">
        <DailyExpenseChart
          days={summary.dailyExpenses}
          averageSatang={summary.averageDailyExpenseSatang}
          today={summary.today}
        />
      </Section>

      <div className="grid gap-section lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-section">
          <Section title="งบค่ากิน">
            {foodBudget.ok ? (
              <FoodBudgets
                rows={foodBudget.data.members}
                household={household}
                href={cyclePath('/budgets', summary.cycle.start)}
              />
            ) : (
              <p role="alert" className="text-body text-over">
                {foodBudget.message}
              </p>
            )}
          </Section>
          <OverBudgetCategories categories={summary.overBudgetCategories} href={cyclePath('/budgets', summary.cycle.start)} />
        </div>
        <ExpenseByMember summary={summary} household={household} />
      </div>

      <div className="grid gap-section lg:grid-cols-2">
        <ExpenseByCategory summary={summary} />
        <LargestExpenses summary={summary} />
      </div>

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

      <section
        aria-label="ให้ยืมและรับคืน"
        className={cn(tileClass, 'flex flex-wrap items-baseline gap-x-5 gap-y-1')}
      >
        <dl className="flex flex-wrap gap-x-5 gap-y-1">
          <InlineFigure label="ให้ยืม" satang={summary.loanOutSatang} />
          <InlineFigure label="รับคืน" satang={summary.loanRepaymentSatang} />
        </dl>
        <p className="text-caption text-ink-2">ไม่นับรวมในรายรับ รายจ่าย คงเหลือ และอัตราการออม</p>
      </section>

      <Link href={cyclePath('/entries', summary.cycle.start)} className={secondaryButtonClass}>
        ดูรายการของรอบนี้
      </Link>
    </>
  );
}

function changeLabel(change: ChangeSincePrevious): string {
  if (change.changeSatang === 0) return 'เท่าเดิม';
  const direction = change.changeSatang > 0 ? 'เพิ่มขึ้น' : 'ลดลง';
  const amount = formatBaht(Math.abs(change.changeSatang));
  if (change.changeBasisPoints === null) return `${direction} ${amount}`;
  return `${direction} ${amount} (${formatPercent(Math.abs(change.changeBasisPoints))})`;
}
