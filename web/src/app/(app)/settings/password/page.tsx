import type { Metadata } from 'next';
import Link from 'next/link';
import { CloseIcon } from '@/components/icons';
import { ScreenTitle } from '@/components/page-parts';
import { apiGet, type Member } from '@/lib/api';
import { ChangePasswordForm } from './change-password-form';

export const metadata: Metadata = { title: 'เปลี่ยนรหัสผ่าน' };

export default async function ChangePasswordPage() {
  const me = await apiGet<{ member: Member }>('/auth/me');

  return (
    <main className="mx-auto flex min-h-dvh max-w-app flex-col gap-section px-gutter pt-[calc(var(--spacing-safe-top)+var(--spacing-section))]">
      <header className="flex items-center justify-between gap-3">
        <ScreenTitle>เปลี่ยนรหัสผ่าน</ScreenTitle>
        <Link
          href="/settings"
          aria-label="ปิด"
          className="-mr-2 flex size-11 items-center justify-center text-ink outline-none focus-visible:outline-2 focus-visible:outline-ink"
        >
          <CloseIcon />
        </Link>
      </header>
      {me.ok ? (
        <ChangePasswordForm username={me.data.member.username} />
      ) : (
        <p role="alert" className="text-body text-over">
          {me.message}
        </p>
      )}
    </main>
  );
}
