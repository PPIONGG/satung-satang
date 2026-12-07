'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { fieldBoxClass, fieldBoxInputClass, smallPrimaryButtonClass } from '@/components/page-parts';
import { callApi } from '@/lib/browser-api';
import { cn } from '@/lib/utils';

export function SetBudgetForm({
  memberId,
  memberName,
  currentBudget,
  onSaved,
}: {
  memberId: string;
  memberName: string;
  currentBudget: string;
  onSaved?: () => void;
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
    onSaved?.();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label className="flex flex-col gap-2">
        <span className="text-label">งบค่ากินต่อรอบบัญชีของ{memberName}</span>
        <span className="flex items-center gap-2">
          <span className={cn(fieldBoxClass, 'flex-1')}>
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
              className={cn(fieldBoxInputClass, 'money text-figure-md')}
            />
          </span>
          <button
            type="submit"
            disabled={busy || unchanged || amount.trim() === ''}
            className={cn(smallPrimaryButtonClass, 'shrink-0')}
          >
            {busy ? 'กำลังบันทึก…' : 'บันทึกงบ'}
          </button>
        </span>
      </label>
      {message && (
        <p role={message.failed ? 'alert' : 'status'} className={cn('text-caption', message.failed ? 'text-over' : 'text-ink-2')}>
          {message.text}
        </p>
      )}
    </form>
  );
}
