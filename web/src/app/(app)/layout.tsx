import { redirect } from 'next/navigation';
import { apiGet, type Member } from '@/lib/api';
import { RecordPanelProvider } from '@/components/record-panel';
import { SessionKeeper } from './session-keeper';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await apiGet<{ member: Member }>('/auth/me');
  if (!me.ok && me.status === 401) redirect('/login');
  if (!me.ok) {
    return (
      <main className="mx-auto max-w-page px-gutter pt-section">
        <p role="alert" className="text-body text-over">
          {me.message}
        </p>
      </main>
    );
  }

  return (
    <>
      <SessionKeeper />
      <RecordPanelProvider>{children}</RecordPanelProvider>
    </>
  );
}
