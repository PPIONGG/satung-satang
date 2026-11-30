import { connection } from 'next/server';
import { Suspense } from 'react';
import { fetchStatus, type SystemStatus } from '@/lib/api';

export default function Home() {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-semibold">สตุ้งสตางค์</h1>
      <Suspense fallback={<p className="text-stone-500">กำลังตรวจสถานะระบบ…</p>}>
        <StatusCard />
      </Suspense>
    </main>
  );
}

async function StatusCard() {
  // Ask the API on every request, never at build time.
  await connection();
  const status = await fetchStatus();
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-5">
      <h2 className="mb-4 font-medium">สถานะระบบ</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-stone-500">API</dt>
        <dd>{status.reachable ? <Ok>ทำงาน</Ok> : <Down>เชื่อมต่อไม่ได้</Down>}</dd>
        <dt className="text-stone-500">ฐานข้อมูล</dt>
        <dd>
          <DatabaseLine status={status} />
        </dd>
        {status.reachable && (
          <>
            <dt className="text-stone-500">วันนี้</dt>
            <dd>{formatThaiDate(status.today)}</dd>
          </>
        )}
      </dl>
    </section>
  );
}

function DatabaseLine({ status }: { status: SystemStatus }) {
  if (!status.reachable) return <span className="text-stone-400">ไม่ทราบ</span>;
  if (status.database.status === 'down') return <Down>เชื่อมต่อไม่ได้</Down>;
  return (
    <>
      <Ok>ทำงาน</Ok>
      <span className="mt-1 block text-xs text-stone-500">{status.database.version}</span>
    </>
  );
}

function Ok({ children }: { children: React.ReactNode }) {
  return <span className="font-medium text-emerald-700">{children}</span>;
}

function Down({ children }: { children: React.ReactNode }) {
  return <span className="font-medium text-red-700">{children}</span>;
}

/** "2027-01-01" → "1 มกราคม 2570". The date is already Thailand's, so format it as UTC. */
function formatThaiDate(isoDate: string): string {
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}
