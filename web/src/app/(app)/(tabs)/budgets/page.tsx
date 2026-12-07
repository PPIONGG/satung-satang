import type { Metadata } from 'next';
import Link from 'next/link';
import { CycleSwitcher, cycleQuery } from '@/components/cycle-switcher';
import { cardClass, liftsOnHover, ScreenTitle } from '@/components/page-parts';
import { apiGet, type Budgets, type FoodBudget } from '@/lib/api';
import { cycleStateOf } from '@/lib/food-hero';
import { cn } from '@/lib/utils';
import { FoodBudgetView } from './food-budget-view';

export const metadata: Metadata = { title: 'งบ' };

export default async function BudgetsPage({ searchParams }: { searchParams: Promise<{ cycle?: string }> }) {
  const { cycle: dateInCycle } = await searchParams;
  const query = cycleQuery(dateInCycle);
  const [food, budgets] = await Promise.all([apiGet<FoodBudget>('/food-budget' + query), apiGet<Budgets>('/budgets' + query)]);
  const failed = [food, budgets].find((result) => !result.ok);

  return (
    <>
      <ScreenTitle>งบ</ScreenTitle>
      {food.ok && budgets.ok ? (
        <>
          <CycleSwitcher cycle={food.data.cycle} page="/budgets" />
          <section aria-labelledby="food-budget-title" className="flex min-w-0 flex-col gap-3">
            <h2 id="food-budget-title" className="text-section-title">
              งบค่ากิน
            </h2>
            <FoodBudgetView members={food.data.members} state={cycleStateOf(food.data)} today={food.data.today} changeable={budgets.data.changeable} />
          </section>
          <Link href="/budgets/fixed-costs" className={cn(cardClass, liftsOnHover, 'flex min-w-0 items-center justify-between gap-3 p-4')}>
            <span className="flex min-w-0 flex-col">
              <span className="text-label">ค่าใช้จ่ายคงที่</span>
              <span className="text-caption text-ink-2">รอบบัญชีหนึ่งบ้านต้องจ่ายเท่าไร และแต่ละคนรับเท่าไร</span>
            </span>
            <span aria-hidden="true" className="text-ink-2">
              ›
            </span>
          </Link>
        </>
      ) : (
        <p role="alert" className="text-body text-over">
          {failed && !failed.ok ? failed.message : null}
        </p>
      )}
    </>
  );
}
