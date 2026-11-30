import type { Metadata } from 'next';
import Link from 'next/link';
import { CloseIcon } from '@/components/icons';
import { NoContentYet, ScreenTitle } from '@/components/page-parts';

export const metadata: Metadata = { title: 'บันทึกรายการ' };

export default function RecordEntryPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-app flex-col gap-section px-gutter pt-[calc(var(--spacing-safe-top)+var(--spacing-section))] pb-[calc(var(--spacing-safe-bottom)+var(--spacing-section))]">
      <header className="flex items-center justify-between gap-3">
        <ScreenTitle>บันทึกรายการ</ScreenTitle>
        <Link
          href="/"
          aria-label="ปิด"
          className="-mr-2 flex size-11 items-center justify-center text-ink outline-none focus-visible:outline-2 focus-visible:outline-ink"
        >
          <CloseIcon />
        </Link>
      </header>
      <NoContentYet />
    </main>
  );
}
