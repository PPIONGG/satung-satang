'use client';

import { type FormEvent, useState } from 'react';
import { SplitPicker } from '@/app/(app)/entries/new/split-picker';
import { AmountField, CategoryPicker, KEPT_WHEN_OFFLINE, SaveBar, TitleField } from '@/components/page-parts';
import type { CategoryChoice, HouseholdMember } from '@/lib/api';
import { callApi } from '@/lib/browser-api';
import { missingRecurringEntryStep } from '@/lib/fixed-costs';
import { missingSplitStep, previewShares, type SplitDraft, splitRequestOf } from '@/lib/split-preview';

interface Draft {
  amount: string;
  categoryId: string;
  title: string;
  split: SplitDraft;
}

export function RecurringEntryForm({
  expenseCategories,
  members,
  viewerId,
  onSaved,
}: {
  expenseCategories: CategoryChoice[];
  members: HouseholdMember[];
  viewerId: string;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<Draft>({
    amount: '',
    categoryId: '',
    title: '',
    split: { splitMethod: 'SOLO', soloMemberId: viewerId, customShares: {} },
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSplit = members.length === 2;
  const shares = previewShares(draft.split, draft.amount, members, viewerId);
  const missing = missingRecurringEntryStep(draft) ?? (canSplit ? missingSplitStep(draft.split, shares, draft.amount) : null);

  function update<K extends keyof Draft>(field: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
    setError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (missing || busy) return;
    setBusy(true);
    setError(null);
    const result = await callApi<unknown>('POST', '/recurring-entries', {
      title: draft.title,
      amount: draft.amount,
      categoryId: draft.categoryId,
      ...(canSplit ? splitRequestOf(draft.split, shares) : {}),
    });
    if (result.ok) {
      onSaved();
      return;
    }
    setError(result.status === 0 ? `${result.message} ${KEPT_WHEN_OFFLINE}` : result.message);
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-section bg-inherit">
      <AmountField label="จำนวนเงินต่อรอบบัญชี" value={draft.amount} onChange={(amount) => update('amount', amount)} />
      <CategoryPicker
        categories={expenseCategories}
        selectedId={draft.categoryId}
        emptyText="ยังไม่มีหมวดรายจ่าย"
        onSelect={(categoryId) => update('categoryId', categoryId)}
      />
      <TitleField label="ชื่อรายการประจำ" value={draft.title} onChange={(title) => update('title', title)} />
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
      <SaveBar
        error={error}
        hint={missing ?? (canSplit ? 'ตรวจส่วนแบ่งของแต่ละคนแล้วกดบันทึก' : 'วิธีแบ่ง: ของฉันคนเดียว')}
        busy={busy}
        disabled={missing !== null || busy}
      />
    </form>
  );
}
