'use client';

import { ConfirmDelete } from '@/components/confirm-delete';
import { chipClass, fieldClass, secondaryButtonClass } from '@/components/page-parts';
import type { RecurringFrequency } from '@/lib/api';
import { formatMonthShort } from '@/lib/format';
import { cn } from '@/lib/utils';

export const RECURRING_ENTRY_NOT_FOUND = 'RECURRING_ENTRY_NOT_FOUND';

const FREQUENCIES: { value: RecurringFrequency; label: string }[] = [
  { value: 'EVERY_CYCLE', label: 'ทุกรอบบัญชี' },
  { value: 'YEARLY', label: 'รายปี' },
];
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function FrequencyField({ frequency, onChange }: { frequency: RecurringFrequency; onChange: (frequency: RecurringFrequency) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-label">ความถี่</legend>
      <div className="grid grid-cols-2 gap-2">
        {FREQUENCIES.map((choice) => (
          <button key={choice.value} type="button" aria-pressed={frequency === choice.value} onClick={() => onChange(choice.value)} className={chipClass}>
            {choice.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function DueField({
  dueDay,
  dueMonth,
  yearly,
  onDueDayChange,
  onDueMonthChange,
}: {
  dueDay: string;
  dueMonth: number | null;
  yearly: boolean;
  onDueDayChange: (dueDay: string) => void;
  onDueMonthChange: (dueMonth: number | null) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-label">
        วันครบกำหนด <span className="font-normal text-ink-2">ไม่บังคับ</span>
      </legend>
      <div className="flex gap-2">
        <input
          aria-label="วันที่ครบกำหนด"
          inputMode="numeric"
          autoComplete="off"
          placeholder="วันที่ 1–31"
          value={dueDay}
          onChange={(event) => onDueDayChange(event.target.value)}
          className={cn(fieldClass, 'w-0 flex-1')}
        />
        {yearly && (
          <select
            aria-label="เดือนที่ครบกำหนด"
            value={dueMonth ?? ''}
            onChange={(event) => onDueMonthChange(event.target.value === '' ? null : Number(event.target.value))}
            className={cn(fieldClass, 'w-0 flex-1')}
          >
            <option value="">ไม่ระบุเดือน</option>
            {MONTHS.map((month) => (
              <option key={month} value={month}>
                {formatMonthShort(month)}
              </option>
            ))}
          </select>
        )}
      </div>
    </fieldset>
  );
}

export function StopOrDelete({
  id,
  stopped,
  edited,
  countedIn,
  busy,
  deleting,
  onStoppedChange,
  onDeletingChange,
  onDeleted,
}: {
  id: string;
  stopped: boolean;
  edited: boolean;
  countedIn: string;
  busy: boolean;
  deleting: boolean;
  onStoppedChange: (stopped: boolean) => void;
  onDeletingChange: (deleting: boolean) => void;
  onDeleted: () => void;
}) {
  return (
    <section aria-labelledby="stop-or-delete-title" className="flex flex-col gap-3 border-t-2 border-line pt-4">
      <h3 id="stop-or-delete-title" className="text-label">
        หยุดหรือลบ
      </h3>
      <p className="text-caption text-ink-2">
        {edited
          ? 'บันทึกสิ่งที่แก้ไว้ข้างบนก่อน แล้วค่อยหยุดหรือกลับมาใช้ต่อ'
          : stopped
            ? `รายการประจำนี้หยุดแล้ว จึงไม่ถูกนับใน${countedIn}`
            : `รายการประจำที่หยุดแล้วยังอยู่ในหน้านี้ แต่ไม่ถูกนับใน${countedIn}`}
      </p>
      <button type="button" disabled={busy || deleting || edited} onClick={() => onStoppedChange(!stopped)} className={secondaryButtonClass}>
        {stopped ? 'กลับมาใช้ต่อ' : 'หยุดรายการประจำ'}
      </button>
      <ConfirmDelete
        label="ลบรายการประจำ"
        warning="ลบรายการประจำนี้ถาวร กู้คืนไม่ได้"
        path={`/recurring-entries/${id}`}
        alreadyDeletedCode={RECURRING_ENTRY_NOT_FOUND}
        disabled={busy}
        onBusyChange={onDeletingChange}
        onDeleted={onDeleted}
      />
    </section>
  );
}
