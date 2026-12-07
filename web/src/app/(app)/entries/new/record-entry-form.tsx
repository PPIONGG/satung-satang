'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { AmountField, CategoryPicker, chipClass, compactChipClass, fieldClass, KEPT_WHEN_OFFLINE, SaveBar, TitleField } from '@/components/page-parts';
import type { CategoryChoice, Entry, EntryType, HouseholdMember, MealKind } from '@/lib/api';
import { callApi } from '@/lib/browser-api';
import { ENTRY_TYPES } from '@/lib/entry-types';
import { MEAL_KINDS } from '@/lib/meal-kinds';
import { satangToBahtText } from '@/lib/money';
import type { CalendarDate } from '@/lib/format';
import { DayPicker } from './day-picker';
import { SplitPicker } from './split-picker';
import { missingSplitStep, previewShares, type SharePreview, type SplitDraft, splitRequestOf } from '@/lib/split-preview';
import { cn } from '@/lib/utils';

const NOTE_MAX_LENGTH = 500;

interface Draft {
  type: EntryType;
  amount: string;
  categoryId: string;
  mealKind: MealKind | null;
  title: string;
  pickedDate: CalendarDate | null;
  note: string;
  split: SplitDraft;
}

function missingStep(
  draft: Draft,
  shares: SharePreview[],
  requiresCategory: boolean,
  requiresMealKind: boolean,
): string | null {
  if (!draft.amount.trim()) return 'ใส่จำนวนเงินก่อน';
  if (requiresCategory && !draft.categoryId) return 'เลือกหมวดก่อน';
  if (requiresMealKind && !draft.mealKind) return 'เลือกชนิดค่ากินก่อน';
  if (!draft.title.trim()) return 'ใส่ชื่อรายการก่อน';
  if (draft.type !== 'EXPENSE') return null;
  return missingSplitStep(draft.split, shares, draft.amount);
}


function blankDraft(recorderId: string): Draft {
  return {
    type: 'EXPENSE',
    amount: '',
    categoryId: '',
    mealKind: null,
    title: '',
    pickedDate: null,
    note: '',
    split: { splitMethod: 'SOLO', soloMemberId: recorderId, customShares: {} },
  };
}

function draftOf(entry: Entry): Draft {
  return {
    type: entry.type,
    amount: satangToBahtText(entry.totalSatang),
    categoryId: entry.category?.id ?? '',
    mealKind: entry.mealKind,
    title: entry.title,
    pickedDate: entry.date,
    note: entry.note ?? '',
    split: {
      splitMethod: entry.splitMethod ?? 'SOLO',
      soloMemberId: entry.shares[0]?.member.id ?? entry.createdBy.id,
      customShares: Object.fromEntries(
        entry.shares.map((share) => [share.member.id, satangToBahtText(share.amountSatang)]),
      ),
    },
  };
}

function withKeptCategory(categories: CategoryChoice[], editing: Entry | undefined, kind: EntryType): CategoryChoice[] {
  const kept = editing?.type === kind ? editing.category : null;
  if (!kept || categories.some((category) => category.id === kept.id)) return categories;
  return [...categories, { ...kept, requiresMealKind: editing?.mealKind != null }];
}

export function RecordEntryForm({
  expenseCategories,
  incomeCategories,
  today,
  members,
  viewerId,
  editing,
  onSaved,
}: {
  expenseCategories: CategoryChoice[];
  incomeCategories: CategoryChoice[];
  today: CalendarDate;
  members: HouseholdMember[];
  viewerId: string;
  editing?: Entry;
  onSaved?: (entry: Entry) => void;
}) {
  const router = useRouter();
  const recorderId = editing?.createdBy.id ?? viewerId;
  const [draft, setDraft] = useState<Draft>(() => (editing ? draftOf(editing) : blankDraft(recorderId)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isExpense = draft.type === 'EXPENSE';
  const requiresCategory = isExpense || draft.type === 'INCOME';
  const categories = isExpense
    ? withKeptCategory(expenseCategories, editing, 'EXPENSE')
    : withKeptCategory(incomeCategories, editing, 'INCOME');
  const owner = editing?.owner ?? editing?.createdBy;
  const canSplit = isExpense && members.length === 2;
  const shares = previewShares(draft.split, draft.amount, members, recorderId);
  const requiresMealKind =
    isExpense && categories.some((category) => category.id === draft.categoryId && category.requiresMealKind);
  const missing = missingStep(draft, shares, requiresCategory, requiresMealKind);
  const readyHint = !isExpense
    ? owner && owner.id !== viewerId
      ? `รายการนี้เป็นของ${owner.displayName}คนเดียว`
      : 'รายการนี้เป็นของฉันคนเดียว'
    : canSplit
      ? 'ตรวจส่วนแบ่งของแต่ละคนแล้วกดบันทึก'
      : 'วิธีแบ่ง: ของฉันคนเดียว';

  function update<K extends keyof Draft>(field: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
    setError(null);
  }

  function changeType(type: EntryType) {
    setDraft((current) => (current.type === type ? current : { ...current, type, categoryId: '', mealKind: null }));
    setError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (missing || busy) return;
    setBusy(true);
    setError(null);
    const result = await callApi<{ entry: Entry }>(editing ? 'PUT' : 'POST', editing ? `/entries/${editing.id}` : '/entries', {
      type: draft.type,
      amount: draft.amount,
      categoryId: requiresCategory ? draft.categoryId : undefined,
      mealKind: requiresMealKind ? draft.mealKind : undefined,
      title: draft.title,
      date: draft.pickedDate ?? undefined,
      note: draft.note,
      ...(canSplit ? splitRequestOf(draft.split, shares) : {}),
    });
    if (result.ok) {
      if (onSaved) {
        onSaved(result.data.entry);
        return;
      }
      if (editing) router.replace(`/entries/${result.data.entry.id}`);
      else router.push(`/entries?cycle=${result.data.entry.date}&recorded=${result.data.entry.id}`);
      router.refresh();
      return;
    }
    setError(result.status === 0 ? `${result.message} ${KEPT_WHEN_OFFLINE}` : result.message);
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-section bg-inherit">
      <fieldset>
        <legend className="mb-2 text-label">ประเภทรายการ</legend>
        <div className="grid grid-cols-4 gap-2">
          {ENTRY_TYPES.map((type) => (
            <button
              key={type.value}
              type="button"
              aria-pressed={draft.type === type.value}
              onClick={() => changeType(type.value)}
              className={compactChipClass}
            >
              {type.label}
            </button>
          ))}
        </div>
      </fieldset>

      <AmountField label="จำนวนเงิน" value={draft.amount} onChange={(amount) => update('amount', amount)} />

      {requiresCategory && (
        <CategoryPicker
          categories={categories}
          selectedId={draft.categoryId}
          emptyText={isExpense ? 'ยังไม่มีหมวดรายจ่าย' : 'ยังไม่มีหมวดรายรับ'}
          onSelect={(categoryId) => update('categoryId', categoryId)}
        />
      )}

      {requiresMealKind && (
        <fieldset>
          <legend className="mb-2 text-label">ชนิดค่ากิน</legend>
          <div className="grid grid-cols-2 gap-2">
            {MEAL_KINDS.map((kind) => (
              <button
                key={kind.value}
                type="button"
                aria-pressed={draft.mealKind === kind.value}
                onClick={() => update('mealKind', kind.value)}
                className={chipClass}
              >
                {kind.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <TitleField label="ชื่อรายการ" value={draft.title} onChange={(title) => update('title', title)} />

      {canSplit && (
        <SplitPicker
          split={draft.split}
          amount={draft.amount}
          members={members}
          viewerId={viewerId}
          shares={shares}
          onChange={(split) => update('split', split)}
        />
      )}

      <DayPicker today={today} selected={draft.pickedDate ?? today} onSelect={(date) => update('pickedDate', date)} />

      <label className="flex flex-col gap-2">
        <span className="text-label">
          หมายเหตุ <span className="font-normal text-ink-2">ไม่บังคับ</span>
        </span>
        <input
          name="note"
          autoComplete="off"
          maxLength={NOTE_MAX_LENGTH}
          value={draft.note}
          onChange={(event) => update('note', event.target.value)}
          className={cn(fieldClass, 'w-full')}
        />
      </label>

      <SaveBar error={error} hint={missing ?? readyHint} busy={busy} disabled={missing !== null || busy} />
    </form>
  );
}
