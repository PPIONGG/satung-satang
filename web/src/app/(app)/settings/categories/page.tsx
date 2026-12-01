import type { Metadata } from 'next';
import { apiGet, type ManagedCategory } from '@/lib/api';
import { ClosableScreen, ScreenError } from '@/components/closable-screen';
import { CategoryList } from './category-list';

export const metadata: Metadata = { title: 'จัดการหมวด' };

export default async function ManageCategoriesPage() {
  const [expense, income] = await Promise.all([
    apiGet<{ categories: ManagedCategory[] }>('/categories/all?kind=EXPENSE'),
    apiGet<{ categories: ManagedCategory[] }>('/categories/all?kind=INCOME'),
  ]);

  return (
    <ClosableScreen title="จัดการหมวด" closeHref="/settings">
      {!expense.ok ? (
        <ScreenError message={expense.message} />
      ) : !income.ok ? (
        <ScreenError message={income.message} />
      ) : (
        <div className="flex flex-col gap-section pb-[calc(var(--spacing-safe-bottom)+var(--spacing-section))]">
          <CategoryList kind="EXPENSE" title="หมวดรายจ่าย" categories={expense.data.categories} />
          <CategoryList kind="INCOME" title="หมวดรายรับ" categories={income.data.categories} />
        </div>
      )}
    </ClosableScreen>
  );
}
