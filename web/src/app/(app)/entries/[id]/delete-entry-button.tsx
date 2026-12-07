'use client';

import { useRouter } from 'next/navigation';
import { ConfirmDelete } from '@/components/confirm-delete';
import type { CalendarDate } from '@/lib/format';

export function DeleteEntryButton({ entryId, entryDate }: { entryId: string; entryDate: CalendarDate }) {
  const router = useRouter();
  return (
    <ConfirmDelete
      label="ลบรายการ"
      warning="ลบรายการนี้ถาวร กู้คืนไม่ได้"
      path={`/entries/${entryId}`}
      alreadyDeletedCode="ENTRY_NOT_FOUND"
      onDeleted={() => {
        router.push(`/entries?cycle=${entryDate}`);
        router.refresh();
      }}
    />
  );
}
