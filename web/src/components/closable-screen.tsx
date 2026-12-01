import Link from 'next/link';
import { CloseIcon } from '@/components/icons';
import { ScreenTitle } from '@/components/page-parts';

export function ClosableScreen({
  title,
  closeHref,
  children,
}: {
  title: string;
  closeHref: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-app flex-col gap-section px-gutter pt-[calc(var(--spacing-safe-top)+var(--spacing-section))]">
      <header className="flex items-center justify-between gap-3">
        <ScreenTitle>{title}</ScreenTitle>
        <Link
          href={closeHref}
          aria-label="ปิด"
          className="-mr-2 flex size-11 items-center justify-center text-ink outline-none focus-visible:outline-2 focus-visible:outline-ink"
        >
          <CloseIcon />
        </Link>
      </header>
      {children}
    </main>
  );
}

export function ScreenError({ message }: { message: string }) {
  return (
    <p role="alert" className="text-body text-over">
      {message}
    </p>
  );
}
