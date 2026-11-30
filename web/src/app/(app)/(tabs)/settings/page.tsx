import type { Metadata } from 'next';
import { ScreenTitle, Section } from '@/components/page-parts';
import { apiGet, type Member, type SystemStatus } from '@/lib/api';
import { LogoutButton } from './logout-button';

export const metadata: Metadata = { title: 'ตั้งค่า' };

export default async function SettingsPage() {
  const [me, status] = await Promise.all([apiGet<{ member: Member }>('/auth/me'), apiGet<SystemStatus>('/status')]);

  return (
    <>
      <ScreenTitle>ตั้งค่า</ScreenTitle>
      <Section title="บัญชี">
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0 truncate text-body">{me.ok ? me.data.member.displayName : ''}</span>
          <LogoutButton />
        </div>
      </Section>
      <Section title="สถานะระบบ">
        {status.ok ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-body">
            <dt className="text-ink-2">ฐานข้อมูล</dt>
            <dd className="min-w-0">
              ทำงาน
              <span className="block break-words text-caption text-ink-2">{status.data.database.version}</span>
            </dd>
            <dt className="text-ink-2">วันนี้</dt>
            <dd>{formatCalendarDateInThai(status.data.today)}</dd>
          </dl>
        ) : (
          <p role="alert" className="text-body text-over">
            {status.message}
          </p>
        )}
      </Section>
    </>
  );
}

function formatCalendarDateInThai(calendarDate: string): string {
  const sameDayInEveryTimeZone = { timeZone: 'UTC' } as const;
  const midnightUtc = new Date(`${calendarDate}T00:00:00Z`);
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', ...sameDayInEveryTimeZone }).format(midnightUtc);
}
