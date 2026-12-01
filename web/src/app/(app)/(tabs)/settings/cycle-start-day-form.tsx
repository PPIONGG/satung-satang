'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { numberFieldClass, secondaryButtonClass, smallPrimaryButtonClass } from '@/components/page-parts';
import { callApi } from '@/lib/browser-api';
import { cn } from '@/lib/utils';

const DAY_OF_MONTH = /^(?:[1-9]|[12]\d|3[01])$/;

export function CycleStartDayForm({ currentDay }: { currentDay: number }) {
  const router = useRouter();
  const [day, setDay] = useState(String(currentDay));
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);
  const typedDay = day.trim();
  const isDayOfMonth = DAY_OF_MONTH.test(typedDay);
  const unchanged = typedDay === String(currentDay);

  function askToConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isDayOfMonth || unchanged) return;
    setMessage(null);
    setConfirming(true);
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    const result = await callApi<{ cycleStartDay: number }>('PUT', '/settings/cycle-start-day', {
      cycleStartDay: Number(typedDay),
    });
    setBusy(false);
    setConfirming(false);
    if (!result.ok) {
      setMessage({ text: result.message, failed: true });
      return;
    }
    setMessage({ text: `รอบบัญชีเริ่มวันที่ ${result.data.cycleStartDay} ของเดือนแล้ว`, failed: false });
    router.refresh();
  }

  return (
    <form onSubmit={askToConfirm} className="flex flex-col gap-3">
      <label className="flex items-center justify-between gap-3">
        <span className="text-body">รอบบัญชีเริ่มวันที่</span>
        <input
          name="cycleStartDay"
          inputMode="numeric"
          autoComplete="off"
          value={day}
          disabled={confirming}
          onChange={(event) => {
            setDay(event.target.value);
            setMessage(null);
          }}
          className={cn(numberFieldClass, 'w-20')}
        />
      </label>
      <p className="text-caption text-ink-2">
        ถ้าวันนั้นตรงกับเสาร์หรืออาทิตย์ รอบจะเริ่มวันศุกร์ก่อนหน้า เดือนที่ไม่มีวันนั้นจะเริ่มวันสุดท้ายของเดือน
      </p>
      {!isDayOfMonth && typedDay !== '' && <p className="text-caption text-over">ใส่เลขวันของเดือน ตั้งแต่ 1 ถึง 31</p>}

      {confirming ? (
        <div role="group" aria-label="ยืนยันการแก้วันเริ่มรอบ" className="flex flex-col gap-3 rounded-tile bg-over-soft px-4 py-3">
          <p role="alert" className="text-body">
            การแก้วันเริ่มรอบเป็นวันที่ {typedDay} มีผลกับทุกรอบบัญชีรวมรอบเก่า ยอดสรุปและงบของรอบเก่าจะเปลี่ยนตาม
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming(false)}
              className={cn(secondaryButtonClass, 'flex-1')}
            >
              ยกเลิก
            </button>
            <button type="button" disabled={busy} onClick={save} className={cn(smallPrimaryButtonClass, 'flex-1')}>
              {busy ? 'กำลังบันทึก…' : 'ยืนยัน'}
            </button>
          </div>
        </div>
      ) : (
        <button type="submit" disabled={!isDayOfMonth || unchanged} className={smallPrimaryButtonClass}>
          แก้วันเริ่มรอบ
        </button>
      )}

      {message && (
        <p role={message.failed ? 'alert' : 'status'} className={cn('text-caption', message.failed ? 'text-over' : 'text-ink-2')}>
          {message.text}
        </p>
      )}
    </form>
  );
}
