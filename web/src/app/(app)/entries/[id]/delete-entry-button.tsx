'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { confirmDangerButtonClass, dangerButtonClass, secondaryButtonClass } from '@/components/page-parts';
import { callApi } from '@/lib/browser-api';
import type { CalendarDate } from '@/lib/format';
import { cn } from '@/lib/utils';

const ALREADY_DELETED = 'ENTRY_NOT_FOUND';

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
    if (result.ok || result.code === ALREADY_DELETED) {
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
      <button type="button" onClick={() => setConfirming(true)} className={dangerButtonClass}>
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
        <button type="button" disabled={busy} onClick={cancel} className={cn(secondaryButtonClass, 'flex-1')}>
          ยกเลิก
        </button>
        <button type="button" disabled={busy} onClick={deleteEntry} className={cn(confirmDangerButtonClass, 'flex-1')}>
          {busy ? 'กำลังลบ…' : 'ยืนยันลบ'}
        </button>
      </div>
    </div>
  );
}
