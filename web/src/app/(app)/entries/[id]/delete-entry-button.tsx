'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { callApi } from '@/lib/browser-api';
import type { CalendarDate } from '@/lib/format';

const ALREADY_DELETED = 404;
const buttonClass =
  'flex min-h-12 flex-1 items-center justify-center px-3 text-label-lg ring-1 ring-line ring-inset outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:text-disabled';

export function DeleteEntryButton({ entryId, entryDate }: { entryId: string; entryDate: CalendarDate }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function deleteEntry() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await callApi<undefined>('DELETE', `/entries/${entryId}`);
    if (result.ok || result.status === ALREADY_DELETED) {
      router.push(`/entries?cycle=${entryDate}`);
      router.refresh();
      return;
    }
    setError(result.message);
    setBusy(false);
  }

  function cancel() {
    setConfirming(false);
    setError(null);
  }

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className={`${buttonClass} text-over`}>
        ลบรายการ
      </button>
    );
  }

  return (
    <div role="group" aria-label="ยืนยันการลบ" className="flex flex-col gap-2">
      <p className="text-body">ลบรายการนี้ถาวร กู้คืนไม่ได้</p>
      {error && (
        <p role="alert" className="text-body text-over">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={cancel} className={buttonClass}>
          ยกเลิก
        </button>
        <button type="button" disabled={busy} onClick={deleteEntry} className={`${buttonClass} bg-over-soft text-over`}>
          {busy ? 'กำลังลบ…' : 'ยืนยันลบ'}
        </button>
      </div>
    </div>
  );
}
