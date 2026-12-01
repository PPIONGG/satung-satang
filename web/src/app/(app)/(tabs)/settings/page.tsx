import type { Metadata } from 'next';
import Link from 'next/link';
import { ScreenTitle, Section } from '@/components/page-parts';
import { apiGet, type Member, type SystemStatus } from '@/lib/api';
import { CycleStartDayForm } from './cycle-start-day-form';
import { LogoutButton } from './logout-button';

export const metadata: Metadata = { title: 'ตั้งค่า' };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ passwordChanged?: string }>;
}) {
  const passwordChanged = (await searchParams).passwordChanged === '1';
  const [me, status, settings] = await Promise.all([
    apiGet<{ member: Member }>('/auth/me'),
    apiGet<SystemStatus>('/status'),
    apiGet<{ cycleStartDay: number }>('/settings'),
  ]);

  return (
    <>
      <ScreenTitle>ตั้งค่า</ScreenTitle>
      {passwordChanged && (
        <p role="status" className="bg-primary-soft px-4 py-3 text-body">
          เปลี่ยนรหัสผ่านแล้ว อุปกรณ์อื่นถูกออกจากระบบแล้ว
        </p>
      )}
      <Section title="บัญชี">
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0 truncate text-body">{me.ok ? me.data.member.displayName : ''}</span>
          <LogoutButton />
        </div>
        <Link
          href="/settings/password"
          className="mt-3 flex min-h-11.5 items-center justify-between border-t border-line pt-3 text-body outline-none focus-visible:outline-2 focus-visible:outline-ink"
        >
          เปลี่ยนรหัสผ่าน
          <span aria-hidden="true" className="text-ink-2">
            ›
          </span>
        </Link>
      </Section>
      <Section title="หมวด">
        <Link
          href="/settings/categories"
          className="flex min-h-11.5 items-center justify-between text-body outline-none focus-visible:outline-2 focus-visible:outline-ink"
        >
          จัดการหมวดรายจ่ายและหมวดรายรับ
          <span aria-hidden="true" className="text-ink-2">
            ›
          </span>
        </Link>
      </Section>
      <Section title="รอบบัญชี">
        {settings.ok ? (
          <CycleStartDayForm key={settings.data.cycleStartDay} currentDay={settings.data.cycleStartDay} />
        ) : (
          <p role="alert" className="text-body text-over">
            {settings.message}
          </p>
        )}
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
