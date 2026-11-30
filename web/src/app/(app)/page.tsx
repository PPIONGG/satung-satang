import { apiGet, type SystemStatus } from '@/lib/api';

export default async function Home() {
  const status = await apiGet<SystemStatus>('/status');
  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-4 py-6">
      <h1 className="text-2xl font-semibold">สตุ้งสตางค์</h1>
      <section className="rounded-xl border bg-card p-5">
        <h2 className="mb-4 font-medium">สถานะระบบ</h2>
        {status.ok ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">ฐานข้อมูล</dt>
            <dd>
              <span className="font-medium">ทำงาน</span>
              <span className="mt-1 block text-xs text-muted-foreground">{status.data.database.version}</span>
            </dd>
            <dt className="text-muted-foreground">วันนี้</dt>
            <dd>{formatCalendarDateInThai(status.data.today)}</dd>
          </dl>
        ) : (
          <p role="alert" className="text-sm text-destructive">
            {status.message}
          </p>
        )}
      </section>
    </main>
  );
}

function formatCalendarDateInThai(calendarDate: string): string {
  const sameDayInEveryTimeZone = { timeZone: 'UTC' } as const;
  const midnightUtc = new Date(`${calendarDate}T00:00:00Z`);
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', ...sameDayInEveryTimeZone }).format(midnightUtc);
}
