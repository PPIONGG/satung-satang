'use client';

import { type FormEvent, useState } from 'react';
import { SplitPicker } from '@/app/(app)/entries/new/split-picker';
import { AmountField, CategoryPicker, KEPT_WHEN_OFFLINE, SaveBar, TitleField } from '@/components/page-parts';
import type { CategoryChoice, HouseholdMember, RecurringEntry } from '@/lib/api';
import { callApi } from '@/lib/browser-api';
import { categoryChoicesKeeping, isSameDraft, missingRecurringEntryStep, type RecurringEntryDraft, recurringEntryDraftOf, recurringEntryRequestOf } from '@/lib/fixed-costs';
import { missingSplitStep, previewShares, splitRequestOf } from '@/lib/split-preview';
import { DueField, FrequencyField, RECURRING_ENTRY_NOT_FOUND, StopOrDelete } from './recurring-form-parts';

function blankDraft(viewerId: string): RecurringEntryDraft {
  return {
    amount: '',
    categoryId: '',
    title: '',
    frequency: 'EVERY_CYCLE',
    dueDay: '',
    dueMonth: null,
    split: { splitMethod: 'SOLO', soloMemberId: viewerId, customShares: {} },
  };
}

export function RecurringEntryForm({
  expenseCategories,
  members,
  viewerId,
  editing,
  onChanged,
  onBusyChange,
  onGone,
}: {
  expenseCategories: CategoryChoice[];
  members: HouseholdMember[];
  viewerId: string;
  editing?: RecurringEntry;
  onChanged: () => void;
  onBusyChange: (busy: boolean) => void;
  onGone: () => void;
}) {
  const [draft, setDraft] = useState<RecurringEntryDraft>(() => (editing ? recurringEntryDraftOf(editing) : blankDraft(viewerId)));
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSplit = members.length === 2;
  const yearly = draft.frequency === 'YEARLY';
  const shares = previewShares(draft.split, draft.amount, members, editing?.createdBy.id ?? viewerId);
  const missing = missingRecurringEntryStep(draft) ?? (canSplit ? missingSplitStep(draft.split, shares, draft.amount) : null);

  const edited = editing !== undefined && !isSameDraft(draft, recurringEntryDraftOf(editing));

  function update<K extends keyof RecurringEntryDraft>(field: K, value: RecurringEntryDraft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
    setError(null);
  }

  async function send(method: 'POST' | 'PUT' | 'PATCH', path: string, body: unknown) {
    if (busy || deleting) return;
    setBusy(true);
    onBusyChange(true);
    setError(null);
    const result = await callApi<unknown>(method, path, body);
    if (result.ok) {
      onChanged();
      return;
    }
    if (result.code === RECURRING_ENTRY_NOT_FOUND) onGone();
    setError(result.status === 0 ? `${result.message} ${KEPT_WHEN_OFFLINE}` : result.message);
    setBusy(false);
    onBusyChange(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (missing) return;
    void send(editing ? 'PUT' : 'POST', editing ? `/recurring-entries/${editing.id}` : '/recurring-entries', {
      ...recurringEntryRequestOf(draft),
      ...(canSplit ? splitRequestOf(draft.split, shares) : {}),
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-section bg-inherit">
      <FrequencyField frequency={draft.frequency} onChange={(frequency) => update('frequency', frequency)} />
      <AmountField label={yearly ? 'จำนวนเงินทั้งปี' : 'จำนวนเงินต่อรอบบัญชี'} value={draft.amount} onChange={(amount) => update('amount', amount)} />
      <CategoryPicker
        categories={categoryChoicesKeeping(expenseCategories, editing?.category)}
        selectedId={draft.categoryId}
        emptyText="ยังไม่มีหมวดรายจ่าย"
        onSelect={(categoryId) => update('categoryId', categoryId)}
      />
      <TitleField label="ชื่อรายการประจำ" value={draft.title} onChange={(title) => update('title', title)} />
      <DueField
        dueDay={draft.dueDay}
        dueMonth={draft.dueMonth}
        yearly={yearly}
        onDueDayChange={(dueDay) => update('dueDay', dueDay)}
        onDueMonthChange={(dueMonth) => update('dueMonth', dueMonth)}
      />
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
      {editing && (
        <StopOrDelete
          id={editing.id}
          stopped={editing.stopped}
          edited={edited}
          countedIn="ค่าใช้จ่ายคงที่"
          busy={busy}
          deleting={deleting}
          onStoppedChange={(stopped) => void send('PATCH', `/recurring-entries/${editing.id}`, { stopped })}
          onDeletingChange={setDeleting}
          onDeleted={onChanged}
        />
      )}
      <SaveBar
        error={error}
        hint={missing ?? (canSplit ? 'ตรวจส่วนแบ่งของแต่ละคนแล้วกดบันทึก' : 'วิธีแบ่ง: ของฉันคนเดียว')}
        busy={busy}
        disabled={missing !== null || busy || deleting}
      />
    </form>
  );
}
