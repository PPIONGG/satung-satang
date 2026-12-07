'use client';

import { useState } from 'react';
import { confirmDangerButtonClass, dangerButtonClass, secondaryButtonClass } from '@/components/page-parts';
import { callApi } from '@/lib/browser-api';
import { cn } from '@/lib/utils';

export function ConfirmDelete({
  label,
  warning,
  path,
  alreadyDeletedCode,
  disabled = false,
  onBusyChange,
  onDeleted,
}: {
  label: string;
  warning: string;
  path: string;
  alreadyDeletedCode: string;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
  onDeleted: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function markBusy(nowBusy: boolean) {
    setBusy(nowBusy);
    onBusyChange?.(nowBusy);
  }

  async function confirmDelete() {
    if (busy || disabled) return;
    markBusy(true);
    setError(null);
    const result = await callApi<undefined>('DELETE', path);
    if (result.ok || result.code === alreadyDeletedCode) {
      onDeleted();
      return;
    }
    setError(result.message);
    markBusy(false);
  }

  function cancel() {
    setConfirming(false);
    setError(null);
  }

  if (!confirming) {
    return (
      <button type="button" disabled={disabled} onClick={() => setConfirming(true)} className={dangerButtonClass}>
        {label}
      </button>
    );
  }

  return (
    <div role="group" aria-label="ยืนยันการลบ" className="flex flex-col gap-2">
      <p className="text-body">{warning}</p>
      {error && (
        <p role="alert" className="text-body text-over">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={cancel} className={cn(secondaryButtonClass, 'flex-1')}>
          ยกเลิก
        </button>
        <button type="button" disabled={busy || disabled} onClick={confirmDelete} className={cn(confirmDangerButtonClass, 'flex-1')}>
          {busy ? 'กำลังลบ…' : 'ยืนยันลบ'}
        </button>
      </div>
    </div>
  );
}
