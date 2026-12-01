import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { appDescription, appName } from '@/lib/brand';
import { cardClass } from '@/components/page-parts';
import { LoginForm } from './login-form';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'เข้าระบบ' };

export default async function LoginPage() {
  if ((await apiGet('/auth/me')).ok) redirect('/');

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-form flex-col justify-center gap-section px-gutter pt-safe-top pb-safe-bottom">
      <header className="flex flex-col gap-1">
        <h1 className="text-display">{appName}</h1>
        <p className="text-body text-ink-2">{appDescription}</p>
      </header>
      <section className={cn(cardClass, 'flex flex-col gap-4 p-5')}>
        <h2 className="text-section-title">เข้าระบบ</h2>
        <LoginForm />
      </section>
    </main>
  );
}
