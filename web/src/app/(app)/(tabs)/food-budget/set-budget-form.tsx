'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { callApi } from '@/lib/browser-api';

export function SetBudgetForm({
  memberId,
  memberName,
  currentBudget,
}: {
  memberId: string;
  memberName: string;
  currentBudget: string;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState(currentBudget);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);
  const unchanged = amount.trim() === currentBudget;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || unchanged) return;
    setBusy(true);
    setMessage(null);
    const result = await callApi<unknown>('PUT', `/food-budget/${memberId}`, { amount });
    setBusy(false);
    if (!result.ok) {
      setMessage({ text: result.message, failed: true });
      return;
    }
    setMessage({ text: 'บันทึกงบแล้ว', failed: false });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label className="flex flex-col gap-2">
        <span className="text-label">งบค่ากินต่อรอบบัญชีของ{memberName}</span>
        <span className="flex items-center gap-2">
          <span className="flex min-w-0 flex-1 items-baseline gap-1 bg-paper px-3 py-2">
            <span className="text-ink-2">฿</span>
            <input
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value);
                setMessage(null);
              }}
              className="w-full min-w-0 bg-transparent text-figure-md tabular-nums outline-none placeholder:text-disabled"
            />
          </span>
          <button
            type="submit"
            disabled={busy || unchanged || amount.trim() === ''}
            className="min-h-11 shrink-0 bg-primary px-4 text-label outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:bg-paper disabled:text-disabled"
          >
            {busy ? 'กำลังบันทึก…' : 'บันทึกงบ'}
          </button>
        </span>
      </label>
      {message && (
        <p role={message.failed ? 'alert' : 'status'} className={`text-caption ${message.failed ? 'text-over' : 'text-ink-2'}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}
