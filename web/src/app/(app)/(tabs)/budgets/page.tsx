import type { Metadata } from 'next';
import { FoodBudgetBar } from '@/components/charts/food-budget-bar';
import { type Segment, SegmentBar } from '@/components/charts/segment-bar';
import { CycleSwitcher, cycleQuery } from '@/components/cycle-switcher';
import { MemberMark } from '@/components/member-mark';
import { cardClass, Line, ScreenTitle, tileClass } from '@/components/page-parts';
import { apiGet, type Budgets, type CategoryChoice, type FoodBudget, type MemberFoodBudget } from '@/lib/api';
import { categoriesToBudget } from '@/lib/budget-form';
import { type CalendarDate, formatBaht, formatSignedBaht } from '@/lib/format';
import { dailyFoodList } from '@/lib/daily-food';
import { memberColours, type MemberSlot, memberSlotOf } from '@/lib/member-slot';
import { satangToBahtText } from '@/lib/money';
import { percentOfWhole } from '@/lib/segments';
import { cn } from '@/lib/utils';
import { DailyFoodList } from './daily-food-list';
import { OtherBudgets } from './other-budgets';
import { SetBudgetForm } from './set-budget-form';

export const metadata: Metadata = { title: 'งบ' };

export default async function BudgetsPage({ searchParams }: { searchParams: Promise<{ cycle?: string }> }) {
  const { cycle: dateInCycle } = await searchParams;
  const query = cycleQuery(dateInCycle);
  const [food, budgets, categories] = await Promise.all([
    apiGet<FoodBudget>('/food-budget' + query),
    apiGet<Budgets>('/budgets' + query),
    apiGet<{ categories: CategoryChoice[] }>('/categories?kind=EXPENSE'),
  ]);
  const failed = [food, budgets, categories].find((result) => !result.ok);

  return (
    <>
      <ScreenTitle>งบ</ScreenTitle>
      {food.ok && budgets.ok && categories.ok ? (
        <>
          <CycleSwitcher cycle={food.data.cycle} page="/budgets" />
          <section aria-labelledby="food-budget-title" className="flex flex-col gap-3">
            <h2 id="food-budget-title" className="text-section-title">
              งบค่ากิน
            </h2>
            <div className="grid gap-section lg:grid-cols-2">
              {food.data.members.map((row) => (
                <MemberBudget
                  key={row.member.id}
                  row={row}
                  today={food.data.today}
                  changeable={budgets.data.changeable}
                  slot={memberSlotOf(
                    food.data.members.map((member) => member.member),
                    row.member.id,
                  )}
                />
              ))}
            </div>
          </section>
          <OtherBudgets
            budgets={budgets.data.budgets.filter((budget) => !budget.category.system)}
            household={food.data.members.map((row) => row.member)}
            choices={categoriesToBudget(categories.data.categories, budgets.data.budgets)}
            changeable={budgets.data.changeable}
          />
        </>
      ) : (
        <p role="alert" className="text-body text-over">
          {failed && !failed.ok ? failed.message : null}
        </p>
      )}
    </>
  );
}

function setBudgetFormId(memberId: string): string {
  return `set-budget-${memberId}`;
}

function MemberBudget({
  row,
  today,
  changeable,
  slot,
}: {
  row: MemberFoodBudget;
  today: CalendarDate | null;
  changeable: boolean;
  slot: MemberSlot | null;
}) {
  const colours = memberColours(slot);
  const dailyFood = dailyFoodList(row, today);

  return (
    <section aria-label={`งบค่ากินของ${row.member.displayName}`} className={cn(cardClass, 'flex min-w-0 flex-col gap-4 p-4 sm:p-5')}>
      <h3 className="flex items-center gap-2 text-section-title">
        <MemberMark slot={slot} />
        {row.member.displayName}
      </h3>

      {row.budgetSatang === null ? (
        <p className="text-body text-ink-2">
          ยังไม่ได้ตั้งงบค่ากิน ใช้ไปแล้ว {formatBaht(row.spentSatang)} ในรอบบัญชีนี้
          {row.spentTodaySatang !== null && ` วันนี้ ${formatBaht(row.spentTodaySatang)}`}
          {changeable && (
            <>
              {' '}
              <a href={`#${setBudgetFormId(row.member.id)}`} className="text-ink underline">
                ไปตั้งงบ
              </a>
            </>
          )}
        </p>
      ) : (
        <div className={cn(tileClass, 'flex flex-col gap-2', row.overBudget && 'bg-over-soft')}>
          <span className="text-label">{row.overBudget ? 'ใช้เกินงบของรอบบัญชีนี้แล้ว' : 'งบที่ยังใช้ได้'}</span>
          <span className={cn('money text-input-amount wrap-anywhere', row.overBudget && 'text-over')}>
            {formatSignedBaht(row.spendableSatang ?? 0)}
          </span>
          <span className="text-body">
            ประหยัดได้ <span className="money">{formatBaht(row.savedSatang ?? 0)}</span>
          </span>
          <span className="text-caption text-ink-2">
            ใช้ไป {formatBaht(row.spentSatang)} จากงบ {formatBaht(row.budgetSatang)}
          </span>
          <FoodBudgetBar
            description={`งบค่ากินของ${row.member.displayName}`}
            budgetSatang={row.budgetSatang}
            row={row}
            colour={colours.bar}
          />
        </div>
      )}

      {row.dailyAllowanceSatang !== null && (
        <dl className="flex flex-col">
          <Line label="งบต่อวัน" value={formatBaht(row.dailyAllowanceSatang)} />
        </dl>
      )}

      {dailyFood && <DailyFoodList list={dailyFood} memberName={row.member.displayName} />}

      <FoodBreakdown row={row} />

      {changeable && (
        <div id={setBudgetFormId(row.member.id)}>
          <SetBudgetForm
            key={`${row.member.id}:${row.budgetSatang}`}
            memberId={row.member.id}
            memberName={row.member.displayName}
            currentBudget={row.budgetSatang === null ? '' : satangToBahtText(row.budgetSatang)}
          />
        </div>
      )}
    </section>
  );
}

type Part = Omit<Segment, 'percentText' | 'valueText'>;

function segmentsOf(parts: Part[], wholeSatang: number): Segment[] {
  return parts.map((part) => ({
    ...part,
    percentText: percentOfWhole(part.value, wholeSatang),
    valueText: formatBaht(part.value),
  }));
}

function FoodBreakdown({ row }: { row: MemberFoodBudget }) {
  if (row.spentSatang === 0) {
    return <p className="text-body text-ink-2">รอบบัญชีนี้ยังไม่มีค่ากิน</p>;
  }
  const meals: Part[] = [
    { label: 'มื้อหลัก', value: row.byMealKind.mainMealSatang, colour: 'seg-a', textColour: 'on-seg-a' },
    { label: 'ขนมและเครื่องดื่ม', value: row.byMealKind.snackAndDrinkSatang, colour: 'seg-b', textColour: 'on-seg-b' },
  ];
  if (row.byMealKind.unspecifiedSatang > 0) {
    meals.push({ label: 'ไม่ได้ระบุชนิดค่ากิน', value: row.byMealKind.unspecifiedSatang, colour: 'seg-c', textColour: 'on-seg-c' });
  }
  const sharing: Part[] = [
    { label: 'กินด้วยกัน', value: row.bySharing.sharedMealSatang, colour: 'seg-a', textColour: 'on-seg-a' },
    { label: 'กินคนเดียว', value: row.bySharing.soloMealSatang, colour: 'seg-b', textColour: 'on-seg-b' },
  ];

  return (
    <div aria-label="แจกแจงค่ากิน" role="group" className="flex flex-col gap-4">
      <SegmentBar title="ชนิดค่ากิน" segments={segmentsOf(meals, row.spentSatang)} />
      <SegmentBar title="กินด้วยกันหรือกินคนเดียว" segments={segmentsOf(sharing, row.spentSatang)} />
    </div>
  );
}
