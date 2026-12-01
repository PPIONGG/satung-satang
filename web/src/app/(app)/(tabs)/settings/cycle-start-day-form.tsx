'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { callApi } from '@/lib/browser-api';

const DAY_OF_MONTH = /^(?:[1-9]|[12]\d|3[01])$/;
const buttonClass =
  'flex min-h-11 flex-1 items-center justify-center px-4 text-label outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:bg-paper disabled:text-disabled';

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
          className="h-11 w-20 bg-paper px-3 text-right text-figure-md tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-ink"
        />
      </label>
      <p className="text-caption text-ink-2">
        ถ้าวันนั้นตรงกับเสาร์หรืออาทิตย์ รอบจะเริ่มวันศุกร์ก่อนหน้า เดือนที่ไม่มีวันนั้นจะเริ่มวันสุดท้ายของเดือน
      </p>
      {!isDayOfMonth && typedDay !== '' && <p className="text-caption text-over">ใส่เลขวันของเดือน ตั้งแต่ 1 ถึง 31</p>}

      {confirming ? (
        <div role="group" aria-label="ยืนยันการแก้วันเริ่มรอบ" className="flex flex-col gap-2 bg-over-soft px-4 py-3">
          <p role="alert" className="text-body">
            การแก้วันเริ่มรอบเป็นวันที่ {typedDay} มีผลกับทุกรอบบัญชีรวมรอบเก่า ยอดสรุปและงบของรอบเก่าจะเปลี่ยนตาม
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming(false)}
              className={`${buttonClass} ring-1 ring-line ring-inset`}
            >
              ยกเลิก
            </button>
            <button type="button" disabled={busy} onClick={save} className={`${buttonClass} bg-primary`}>
              {busy ? 'กำลังบันทึก…' : 'ยืนยัน'}
            </button>
          </div>
        </div>
      ) : (
        <button type="submit" disabled={!isDayOfMonth || unchanged} className={`${buttonClass} bg-primary`}>
          แก้วันเริ่มรอบ
        </button>
      )}

      {message && (
        <p role={message.failed ? 'alert' : 'status'} className={`text-caption ${message.failed ? 'text-over' : 'text-ink-2'}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}
