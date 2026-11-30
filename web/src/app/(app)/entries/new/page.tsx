import type { Metadata } from 'next';
import Link from 'next/link';
import { CloseIcon } from '@/components/icons';
import { ScreenTitle } from '@/components/page-parts';
import { apiGet, type Category, type SystemStatus } from '@/lib/api';
import { asMainPagePath } from '@/lib/main-pages';
import { RecordExpenseForm } from './record-expense-form';

export const metadata: Metadata = { title: 'บันทึกรายการ' };

export default async function RecordEntryPage({ searchParams }: { searchParams: Promise<{ back?: string }> }) {
  const back = asMainPagePath((await searchParams).back);
  const [categories, status] = await Promise.all([
    apiGet<{ categories: Category[] }>('/categories?kind=EXPENSE'),
    apiGet<SystemStatus>('/status'),
  ]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-app flex-col gap-section px-gutter pt-[calc(var(--spacing-safe-top)+var(--spacing-section))]">
      <header className="flex items-center justify-between gap-3">
        <ScreenTitle>บันทึกรายการ</ScreenTitle>
        <Link
          href={back}
          aria-label="ปิด"
          className="-mr-2 flex size-11 items-center justify-center text-ink outline-none focus-visible:outline-2 focus-visible:outline-ink"
        >
          <CloseIcon />
        </Link>
      </header>
      {categories.ok && status.ok ? (
        <RecordExpenseForm categories={categories.data.categories} today={status.data.today} />
      ) : (
        <p role="alert" className="text-body text-over">
          {!categories.ok ? categories.message : !status.ok ? status.message : null}
        </p>
      )}
    </main>
  );
}
