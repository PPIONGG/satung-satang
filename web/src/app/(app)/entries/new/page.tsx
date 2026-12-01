import type { Metadata } from 'next';
import Link from 'next/link';
import { CloseIcon } from '@/components/icons';
import { ScreenTitle } from '@/components/page-parts';
import { apiGet, type CategoryChoice, type HouseholdMember, type Member, type SystemStatus } from '@/lib/api';
import { asMainPagePath } from '@/lib/main-pages';
import { RecordEntryForm } from './record-entry-form';

export const metadata: Metadata = { title: 'บันทึกรายการ' };

export default async function RecordEntryPage({ searchParams }: { searchParams: Promise<{ back?: string }> }) {
  const back = asMainPagePath((await searchParams).back);
  const [expenseCategories, incomeCategories, status, members, me] = await Promise.all([
    apiGet<{ categories: CategoryChoice[] }>('/categories?kind=EXPENSE'),
    apiGet<{ categories: CategoryChoice[] }>('/categories?kind=INCOME'),
    apiGet<SystemStatus>('/status'),
    apiGet<{ members: HouseholdMember[] }>('/members'),
    apiGet<{ member: Member }>('/auth/me'),
  ]);
  const failed = [expenseCategories, incomeCategories, status, members, me].find((result) => !result.ok);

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
      {expenseCategories.ok && incomeCategories.ok && status.ok && members.ok && me.ok ? (
        <RecordEntryForm
          expenseCategories={expenseCategories.data.categories}
          incomeCategories={incomeCategories.data.categories}
          today={status.data.today}
          members={members.data.members}
          recorderId={me.data.member.id}
        />
      ) : (
        <p role="alert" className="text-body text-over">
          {failed && !failed.ok ? failed.message : null}
        </p>
      )}
    </main>
  );
}
