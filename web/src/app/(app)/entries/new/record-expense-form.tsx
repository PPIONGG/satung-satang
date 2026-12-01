'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { PrimaryButton } from '@/components/primary-button';
import { Input } from '@/components/ui/input';
import type { Category, Entry, HouseholdMember } from '@/lib/api';
import { callApi } from '@/lib/browser-api';
import type { CalendarDate } from '@/lib/format';
import { DayPicker } from './day-picker';
import { SplitPicker } from './split-picker';
import { customSharesGap, previewShares, type SharePreview, type SplitDraft } from './split-preview';

const TITLE_MAX_LENGTH = 100;
const NOTE_MAX_LENGTH = 500;
const KEPT_WHEN_OFFLINE = 'ข้อมูลที่กรอกยังอยู่ กดบันทึกอีกครั้งเมื่อต่อเน็ตได้';

interface Draft {
  amount: string;
  categoryId: string;
  title: string;
  pickedDate: CalendarDate | null;
  note: string;
  split: SplitDraft;
}

function missingStep(draft: Draft, shares: SharePreview[]): string | null {
  if (!draft.amount.trim()) return 'ใส่จำนวนเงินก่อน';
  if (!draft.categoryId) return 'เลือกหมวดก่อน';
  if (!draft.title.trim()) return 'ใส่ชื่อรายการก่อน';
  if (draft.split.splitMethod === 'CUSTOM') {
    if (shares.some((share) => !draft.split.customShares[share.member.id]?.trim())) return 'ใส่ส่วนแบ่งของแต่ละคนก่อน';
    if (shares.some((share) => !share.satang)) return 'ส่วนแบ่งของแต่ละคนต้องเป็นจำนวนเงินที่มากกว่าศูนย์';
    if (customSharesGap(shares, draft.amount) !== 0) return 'ส่วนแบ่งรวมกันต้องเท่ากับยอดเต็ม';
  }
  if (draft.split.splitMethod === 'HALF' && shares.some((share) => share.satang === 0)) {
    return 'ยอดเต็มน้อยเกินกว่าจะแบ่งสองคน';
  }
  return null;
}

const fieldClass = 'h-12 bg-paper px-3 shadow-none md:text-base';

function splitFields(split: SplitDraft, shares: SharePreview[]) {
  if (split.splitMethod === 'SOLO') return { splitMethod: split.splitMethod, soloMemberId: split.soloMemberId };
  if (split.splitMethod === 'HALF') return { splitMethod: split.splitMethod };
  return {
    splitMethod: split.splitMethod,
    shares: shares.map((share) => ({ memberId: share.member.id, amount: split.customShares[share.member.id] })),
  };
}

export function RecordExpenseForm({
  categories,
  today,
  members,
  recorderId,
}: {
  categories: Category[];
  today: CalendarDate;
  members: HouseholdMember[];
  recorderId: string;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>({
    amount: '',
    categoryId: '',
    title: '',
    pickedDate: null,
    note: '',
    split: { splitMethod: 'SOLO', soloMemberId: recorderId, customShares: {} },
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSplit = members.length === 2;
  const shares = previewShares(draft.split, draft.amount, members, recorderId);
  const missing = missingStep(draft, shares);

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
      ...splitFields(draft.split, shares),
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

      {canSplit && (
        <SplitPicker
          split={draft.split}
          amount={draft.amount}
          members={members}
          recorderId={recorderId}
          shares={shares}
          onChange={(split) => update('split', split)}
        />
      )}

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
          <p className="text-caption text-ink-2">{missing ?? (canSplit ? 'ตรวจส่วนแบ่งของแต่ละคนแล้วกดบันทึก' : 'วิธีแบ่ง: ของฉันคนเดียว')}</p>
        )}
        <PrimaryButton type="submit" disabled={missing !== null || busy}>
          {busy ? 'กำลังบันทึก…' : 'บันทึก'}
        </PrimaryButton>
      </div>
    </form>
  );
}
