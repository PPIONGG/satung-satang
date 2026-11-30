import { redirect } from 'next/navigation';
import { apiGet, type Member } from '@/lib/api';
import { LogoutButton } from './logout-button';
import { SessionKeeper } from './session-keeper';

/**
 * Every page in (app) needs a session. Without one, or once it has ended,
 * the visitor goes to /login (story 7).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await apiGet<{ member: Member }>('/auth/me');
  if (!me.ok && me.status === 401) redirect('/login');
  if (!me.ok) {
    return (
      <main className="mx-auto max-w-md px-4 py-10">
        <p role="alert" className="text-destructive">
          {me.message}
        </p>
      </main>
    );
  }

  return (
    <>
      <SessionKeeper />
      <header className="mx-auto flex max-w-md items-center justify-between px-4 pt-6">
        <span className="text-sm text-muted-foreground">{me.data.member.displayName}</span>
        <LogoutButton />
      </header>
      {children}
    </>
  );
}
