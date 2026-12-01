'use client';

import { primaryButtonClass } from '@/components/page-parts';
import { useRecordPanel } from '@/components/record-panel';
import type { Entry } from '@/lib/api';

export function EditEntryButton({ entry }: { entry: Entry }) {
  const { openEdit } = useRecordPanel();
  return (
    <button type="button" onClick={(event) => openEdit(entry, event.currentTarget)} className={primaryButtonClass}>
      แก้ไข
    </button>
  );
}
