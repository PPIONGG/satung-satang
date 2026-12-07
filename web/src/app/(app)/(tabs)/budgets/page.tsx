import type { Metadata } from 'next';
import { CycleSwitcher, cycleQuery } from '@/components/cycle-switcher';
import { ScreenTitle } from '@/components/page-parts';
import { apiGet, type Budgets, type FoodBudget } from '@/lib/api';
import { cycleStateOf } from '@/lib/food-hero';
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
        </>
      ) : (
        <p role="alert" className="text-body text-over">
          {failed && !failed.ok ? failed.message : null}
        </p>
      )}
    </>
  );
}
