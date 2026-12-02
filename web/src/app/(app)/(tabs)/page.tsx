import type { Metadata } from 'next';
import Link from 'next/link';
import { CycleSwitcher, cyclePath, cycleQuery } from '@/components/cycle-switcher';
import { MemberMark } from '@/components/member-mark';
import { cardClass, liftsOnHover, Line, ScreenTitle, secondaryButtonClass, Section } from '@/components/page-parts';
import { Pig } from '@/components/pig';
import { apiGet, type ChangeSincePrevious, type CycleSummary, type Entry, type FoodBudget, type MemberFoodBudget } from '@/lib/api';
import { type CalendarDate, formatBaht, formatDayHeading, formatPercent, formatShortThaiDate } from '@/lib/format';
import { type MemberSlot, memberSlotOf } from '@/lib/member-slot';
import { pigMood } from '@/lib/pig-mood';
import { todaysEntriesOf } from '@/lib/todays-entries';
import { todayAgainstAllowance } from '@/lib/todays-food';
import { cn } from '@/lib/utils';
import { TodaysEntriesTabs } from './todays-entries-tabs';

export const metadata: Metadata = { title: 'หน้าหลัก' };

interface TodayData {
  date: CalendarDate;
  foodBudget: FoodBudget;
  entries: Entry[];
}

type TodayResult = { ok: true; data: TodayData } | { ok: false; message: string };

async function loadToday(summary: CycleSummary): Promise<TodayResult | null> {
  if (summary.today === null) return null;
  const query = cycleQuery(summary.cycle.start);
  const [foodBudget, entries] = await Promise.all([
    apiGet<FoodBudget>('/food-budget' + query),
    apiGet<{ entries: Entry[] }>('/entries' + query),
  ]);
  if (!foodBudget.ok) return { ok: false, message: foodBudget.message };
  if (!entries.ok) return { ok: false, message: entries.message };
  return { ok: true, data: { date: summary.today, foodBudget: foodBudget.data, entries: entries.data.entries } };
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ cycle?: string }> }) {
  const { cycle: dateInCycle } = await searchParams;
  const result = await apiGet<CycleSummary>('/cycle-summary' + cycleQuery(dateInCycle));
  const today = result.ok ? await loadToday(result.data) : null;

  return (
    <>
      <ScreenTitle>หน้าหลัก</ScreenTitle>
      {result.ok ? (
        <Summary summary={result.data} today={today} />
      ) : (
        <p role="alert" className="text-body text-over">
          {result.message}
        </p>
      )}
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
      </div>
    </section>
  );
}

function TodaysFood({ row, slot, href }: { row: MemberFoodBudget; slot: MemberSlot | null; href: string }) {
  const note = todayAgainstAllowance(row.todayAgainstDailyAllowanceSatang);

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
            href={cyclePath('/food-budget', cycleStart)}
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

function Summary({ summary, today }: { summary: CycleSummary; today: TodayResult | null }) {
  return (
    <>
      <CycleSwitcher cycle={summary.cycle} page="/" />

      <PigAndBalance summary={summary} />

      {today && <Today today={today} cycleStart={summary.cycle.start} />}

      <dl className="grid grid-cols-2 gap-2">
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
              <li key={entry.id} className="border-b border-line last:border-b-0">
                <Link
                  href={`/entries/${entry.id}`}
                  className="flex items-baseline justify-between gap-3 py-3 hover:bg-paper"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-body">
                      {index + 1}. {entry.title}
                    </span>
                    <span className="text-caption text-ink-2">
                      {[entry.category?.name, formatShortThaiDate(entry.date)].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="money shrink-0 text-figure-sm">{formatBaht(entry.totalSatang)}</span>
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
        className={secondaryButtonClass}
      >
        ดูรายการของรอบนี้
      </Link>
    </>
  );
}

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className={cn(cardClass, 'flex min-w-0 flex-col gap-1 p-4')}>
      <dt className="text-caption text-ink-2">{label}</dt>
      <dd className="money text-figure-sm wrap-break-word">{value}</dd>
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
