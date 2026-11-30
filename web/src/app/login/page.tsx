import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { appDescription, appName } from '@/lib/brand';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'เข้าระบบ' };

export default async function LoginPage() {
  if ((await apiGet('/auth/me')).ok) redirect('/');

  return (
    <main className="mx-auto flex min-h-dvh max-w-app flex-col justify-center gap-section px-gutter pt-safe-top pb-safe-bottom">
      <header className="flex flex-col gap-1">
        <h1 className="text-calendar-day">{appName}</h1>
        <p className="text-body text-ink-2">{appDescription}</p>
      </header>
      <section className="flex flex-col gap-4 border-t-3 border-ink pt-2">
        <h2 className="text-section-title">เข้าระบบ</h2>
        <LoginForm />
      </section>
    </main>
  );
}
