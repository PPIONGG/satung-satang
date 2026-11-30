'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { PrimaryButton } from '@/components/primary-button';
import { Input } from '@/components/ui/input';
import type { Category, Entry } from '@/lib/api';
import { callApi } from '@/lib/browser-api';
import type { CalendarDate } from '@/lib/format';
import { DayPicker } from './day-picker';

const TITLE_MAX_LENGTH = 100;
const NOTE_MAX_LENGTH = 500;
const KEPT_WHEN_OFFLINE = 'ข้อมูลที่กรอกยังอยู่ กดบันทึกอีกครั้งเมื่อต่อเน็ตได้';

interface Draft {
  amount: string;
  categoryId: string;
  title: string;
  pickedDate: CalendarDate | null;
  note: string;
}

function missingStep(draft: Draft): string | null {
  if (!draft.amount.trim()) return 'ใส่จำนวนเงินก่อน';
  if (!draft.categoryId) return 'เลือกหมวดก่อน';
  if (!draft.title.trim()) return 'ใส่ชื่อรายการก่อน';
  return null;
}

const fieldClass = 'h-12 bg-paper px-3 shadow-none md:text-base';

export function RecordExpenseForm({ categories, today }: { categories: Category[]; today: CalendarDate }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>({ amount: '', categoryId: '', title: '', pickedDate: null, note: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const missing = missingStep(draft);

  function update<K extends keyof Draft>(field: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
    setError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (missing || busy) return;
    setBusy(true);
    setError(null);
    const result = await callApi<{ entry: Entry }>('POST', '/entries', {
      amount: draft.amount,
      categoryId: draft.categoryId,
      title: draft.title,
      date: draft.pickedDate ?? undefined,
      note: draft.note,
    });
    if (result.ok) {
      router.push(`/entries?recorded=${result.data.entry.id}`);
      return;
    }
    setError(result.status === 0 ? `${result.message} ${KEPT_WHEN_OFFLINE}` : result.message);
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-section">
      <label className="flex flex-col gap-2">
        <span className="text-label">จำนวนเงิน</span>
        <span className="flex items-baseline gap-1 bg-paper px-4 py-2">
          <span className="text-figure-lg text-ink-2">฿</span>
          <input
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={draft.amount}
            onChange={(event) => update('amount', event.target.value)}
            className="w-full min-w-0 bg-transparent text-input-amount tabular-nums outline-none placeholder:text-disabled"
          />
        </span>
      </label>

      <fieldset>
        <legend className="mb-2 text-label">หมวด</legend>
        {categories.length === 0 ? (
          <p className="text-body text-ink-2">ยังไม่มีหมวดรายจ่าย</p>
        ) : (
          <div className="grid grid-cols-2 gap-1">
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                aria-pressed={draft.categoryId === category.id}
                onClick={() => update('categoryId', category.id)}
                className="min-h-11.5 bg-background px-3 py-2 text-left text-body ring-1 ring-line ring-inset outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink aria-pressed:bg-primary aria-pressed:ring-0"
              >
                {category.name}
              </button>
            ))}
          </div>
        )}
      </fieldset>

      <label className="flex flex-col gap-2">
        <span className="text-label">ชื่อรายการ</span>
        <Input
          name="title"
          autoComplete="off"
          maxLength={TITLE_MAX_LENGTH}
          value={draft.title}
          onChange={(event) => update('title', event.target.value)}
          className={fieldClass}
        />
      </label>

      <DayPicker today={today} selected={draft.pickedDate ?? today} onSelect={(date) => update('pickedDate', date)} />

      <label className="flex flex-col gap-2">
        <span className="text-label">
          หมายเหตุ <span className="font-normal text-ink-2">ไม่บังคับ</span>
        </span>
        <Input
          name="note"
          autoComplete="off"
          maxLength={NOTE_MAX_LENGTH}
          value={draft.note}
          onChange={(event) => update('note', event.target.value)}
          className={fieldClass}
        />
      </label>

      <div className="sticky bottom-0 -mx-gutter mt-auto flex flex-col gap-2 border-t border-line bg-background px-gutter pt-3 pb-[calc(var(--spacing-safe-bottom)+var(--spacing)*3)]">
        {error ? (
          <p role="alert" className="text-body text-over">
            {error}
          </p>
        ) : (
          <p className="text-caption text-ink-2">{missing ?? 'วิธีแบ่ง: ของฉันคนเดียว'}</p>
        )}
        <PrimaryButton type="submit" disabled={missing !== null || busy}>
          {busy ? 'กำลังบันทึก…' : 'บันทึก'}
        </PrimaryButton>
      </div>
    </form>
  );
}
