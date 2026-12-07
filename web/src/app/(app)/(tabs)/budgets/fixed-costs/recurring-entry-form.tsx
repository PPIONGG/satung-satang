'use client';

import { type FormEvent, useState } from 'react';
import { SplitPicker } from '@/app/(app)/entries/new/split-picker';
import { ConfirmDelete } from '@/components/confirm-delete';
import { AmountField, CategoryPicker, KEPT_WHEN_OFFLINE, SaveBar, secondaryButtonClass, TitleField } from '@/components/page-parts';
import type { CategoryChoice, HouseholdMember, RecurringEntry } from '@/lib/api';
import { callApi } from '@/lib/browser-api';
import { categoryChoicesKeeping, isSameDraft, missingRecurringEntryStep, type RecurringEntryDraft, recurringEntryDraftOf } from '@/lib/fixed-costs';
import { missingSplitStep, previewShares, splitRequestOf } from '@/lib/split-preview';

const NOT_FOUND = 'RECURRING_ENTRY_NOT_FOUND';

function blankDraft(viewerId: string): RecurringEntryDraft {
  return { amount: '', categoryId: '', title: '', split: { splitMethod: 'SOLO', soloMemberId: viewerId, customShares: {} } };
}

export function RecurringEntryForm({
  expenseCategories,
  members,
  viewerId,
  editing,
  onChanged,
  onGone,
}: {
  expenseCategories: CategoryChoice[];
  members: HouseholdMember[];
  viewerId: string;
  editing?: RecurringEntry;
  onChanged: () => void;
  onGone: () => void;
}) {
  const [draft, setDraft] = useState<RecurringEntryDraft>(() => (editing ? recurringEntryDraftOf(editing) : blankDraft(viewerId)));
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSplit = members.length === 2;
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
    setError(null);
    const result = await callApi<unknown>(method, path, body);
    if (result.ok) {
      onChanged();
      return;
    }
    if (result.code === NOT_FOUND) onGone();
    setError(result.status === 0 ? `${result.message} ${KEPT_WHEN_OFFLINE}` : result.message);
    setBusy(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (missing) return;
    void send(editing ? 'PUT' : 'POST', editing ? `/recurring-entries/${editing.id}` : '/recurring-entries', {
      title: draft.title,
      amount: draft.amount,
      categoryId: draft.categoryId,
      ...(canSplit ? splitRequestOf(draft.split, shares) : {}),
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-section bg-inherit">
      <AmountField label="จำนวนเงินต่อรอบบัญชี" value={draft.amount} onChange={(amount) => update('amount', amount)} />
      <CategoryPicker
        categories={categoryChoicesKeeping(expenseCategories, editing?.category)}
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
      {editing && (
        <section aria-labelledby="stop-or-delete-title" className="flex flex-col gap-3 border-t-2 border-line pt-4">
          <h3 id="stop-or-delete-title" className="text-label">
            หยุดหรือลบ
          </h3>
          <p className="text-caption text-ink-2">
            {edited
              ? 'บันทึกสิ่งที่แก้ไว้ข้างบนก่อน แล้วค่อยหยุดหรือกลับมาใช้ต่อ'
              : editing.stopped
                ? 'รายการประจำนี้หยุดแล้ว จึงไม่ถูกนับในค่าใช้จ่ายคงที่'
                : 'รายการประจำที่หยุดแล้วยังอยู่ในหน้านี้ แต่ไม่ถูกนับในค่าใช้จ่ายคงที่'}
          </p>
          <button
            type="button"
            disabled={busy || deleting || edited}
            onClick={() => void send('PATCH', `/recurring-entries/${editing.id}`, { stopped: !editing.stopped })}
            className={secondaryButtonClass}
          >
            {editing.stopped ? 'กลับมาใช้ต่อ' : 'หยุดรายการประจำ'}
          </button>
          <ConfirmDelete
            label="ลบรายการประจำ"
            warning="ลบรายการประจำนี้ถาวร กู้คืนไม่ได้"
            path={`/recurring-entries/${editing.id}`}
            alreadyDeletedCode={NOT_FOUND}
            disabled={busy}
            onBusyChange={setDeleting}
            onDeleted={onChanged}
          />
        </section>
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
