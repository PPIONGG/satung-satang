import type { Metadata } from 'next';
import { CycleSwitcher, cycleQuery } from '@/components/cycle-switcher';
import { cardClass, Line, ScreenTitle } from '@/components/page-parts';
import { apiGet, type FoodBudget, type MemberFoodBudget } from '@/lib/api';
import { formatBaht, formatSignedBaht } from '@/lib/format';
import { satangToBahtText } from '@/lib/money';
import { SetBudgetForm } from './set-budget-form';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'งบค่ากิน' };

export default async function FoodBudgetPage({ searchParams }: { searchParams: Promise<{ cycle?: string }> }) {
  const { cycle: dateInCycle } = await searchParams;
  const result = await apiGet<FoodBudget>('/food-budget' + cycleQuery(dateInCycle));

  return (
    <>
      <ScreenTitle>งบค่ากิน</ScreenTitle>
      {result.ok ? (
        <>
          <CycleSwitcher cycle={result.data.cycle} page="/food-budget" />
          {result.data.members.map((row) => (
            <MemberBudget key={row.member.id} row={row} />
          ))}
        </>
      ) : (
        <p role="alert" className="text-body text-over">
          {result.message}
        </p>
      )}
    </>
  );
}

function todayLabel(row: MemberFoodBudget): string | null {
  if (row.todayAgainstDailyAllowanceSatang === null) return null;
  return row.todayAgainstDailyAllowanceSatang < 0
    ? `เกินงบต่อวัน ${formatBaht(-row.todayAgainstDailyAllowanceSatang)}`
    : `อยู่ในงบต่อวัน เหลือ ${formatBaht(row.todayAgainstDailyAllowanceSatang)}`;
}

function MemberBudget({ row }: { row: MemberFoodBudget }) {
  const today = todayLabel(row);

  return (
    <section aria-label={`งบค่ากินของ${row.member.displayName}`} className={cn(cardClass, 'flex flex-col gap-3 p-4 sm:p-5')}>
      <h2 className="text-section-title">{row.member.displayName}</h2>

      {row.budgetSatang === null ? (
        <p className="text-body text-ink-2">
          ยังไม่ได้ตั้งงบค่ากิน ใช้ไปแล้ว {formatBaht(row.spentSatang)} ในรอบบัญชีนี้
          {row.spentTodaySatang !== null && ` วันนี้ ${formatBaht(row.spentTodaySatang)}`}
        </p>
      ) : (
        <>
          <div className={cn('flex flex-col gap-1 rounded-tile px-4 py-3', row.overBudget ? 'bg-over-soft' : 'bg-paper')}>
            <span className="text-label">{row.overBudget ? 'ใช้เกินงบของรอบบัญชีนี้แล้ว' : 'งบที่เหลือ'}</span>
            <span className={cn('money text-input-amount wrap-anywhere', row.overBudget ? 'text-over' : '')}>
              {formatSignedBaht(row.remainingSatang ?? 0)}
            </span>
            <span className="text-caption text-ink-2">
              ใช้ไป {formatBaht(row.spentSatang)} จากงบ {formatBaht(row.budgetSatang)}
            </span>
          </div>
          <dl className="flex flex-col">
            <Line label="งบต่อวัน" value={formatBaht(row.dailyAllowanceSatang ?? 0)} />
            {row.spentTodaySatang !== null && (
              <Line label="ค่ากินของวันนี้" value={formatBaht(row.spentTodaySatang)} note={today ?? undefined} over={(row.todayAgainstDailyAllowanceSatang ?? 0) < 0} />
            )}
            {row.remainingDailyAllowanceSatang !== null && (
              <Line label="ใช้ได้วันละ" value={formatBaht(row.remainingDailyAllowanceSatang)} note="ถึงสิ้นรอบบัญชี รวมวันนี้" />
            )}
          </dl>
        </>
      )}

      <dl aria-label="แจกแจงค่ากิน" className="flex flex-col">
        <Line label="มื้อหลัก" value={formatBaht(row.byMealKind.mainMealSatang)} />
        <Line label="ขนมและเครื่องดื่ม" value={formatBaht(row.byMealKind.snackAndDrinkSatang)} />
        {row.byMealKind.unspecifiedSatang > 0 && (
          <Line label="ไม่ได้ระบุชนิดค่ากิน" value={formatBaht(row.byMealKind.unspecifiedSatang)} />
        )}
        <Line label="กินด้วยกัน" value={formatBaht(row.bySharing.sharedMealSatang)} />
        <Line label="กินคนเดียว" value={formatBaht(row.bySharing.soloMealSatang)} />
      </dl>

      <SetBudgetForm
        key={`${row.member.id}:${row.budgetSatang}`}
        memberId={row.member.id}
        memberName={row.member.displayName}
        currentBudget={row.budgetSatang === null ? '' : satangToBahtText(row.budgetSatang)}
      />
    </section>
  );
}
