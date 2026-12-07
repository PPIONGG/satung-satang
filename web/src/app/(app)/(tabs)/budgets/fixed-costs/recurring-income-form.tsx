'use client';

import { type FormEvent, useState } from 'react';
import { MemberMark } from '@/components/member-mark';
import { AmountField, CategoryPicker, chipClass, KEPT_WHEN_OFFLINE, SaveBar, TitleField } from '@/components/page-parts';
import type { CategoryChoice, MemberWithSlot, RecurringIncome } from '@/lib/api';
import { callApi } from '@/lib/browser-api';
import { categoryChoicesKeeping, isSameIncomeDraft, missingRecurringEntryStep, type RecurringIncomeDraft, recurringIncomeDraftOf, recurringIncomeRequestOf } from '@/lib/fixed-costs';
import { DueField, FrequencyField, RECURRING_ENTRY_NOT_FOUND, StopOrDelete } from './recurring-form-parts';

function blankDraft(viewerId: string): RecurringIncomeDraft {
  return { amount: '', categoryId: '', title: '', frequency: 'EVERY_CYCLE', dueDay: '', dueMonth: null, ownerId: viewerId };
}

export function RecurringIncomeForm({
  incomeCategories,
  members,
  viewerId,
  editing,
  onChanged,
  onBusyChange,
  onGone,
}: {
  incomeCategories: CategoryChoice[];
  members: MemberWithSlot[];
  viewerId: string;
  editing?: RecurringIncome;
  onChanged: () => void;
  onBusyChange: (busy: boolean) => void;
  onGone: () => void;
}) {
  const [draft, setDraft] = useState<RecurringIncomeDraft>(() => (editing ? recurringIncomeDraftOf(editing) : blankDraft(viewerId)));
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const yearly = draft.frequency === 'YEARLY';
  const missing = missingRecurringEntryStep(draft);
  const edited = editing !== undefined && !isSameIncomeDraft(draft, recurringIncomeDraftOf(editing));

  function update<K extends keyof RecurringIncomeDraft>(field: K, value: RecurringIncomeDraft[K]) {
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
    void send(editing ? 'PUT' : 'POST', editing ? `/recurring-entries/${editing.id}` : '/recurring-entries', recurringIncomeRequestOf(draft));
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-section bg-inherit">
      <FrequencyField frequency={draft.frequency} onChange={(frequency) => update('frequency', frequency)} />
      <AmountField label={yearly ? 'จำนวนเงินทั้งปี' : 'จำนวนเงินต่อรอบบัญชี'} value={draft.amount} onChange={(amount) => update('amount', amount)} />
      <CategoryPicker
        categories={categoryChoicesKeeping(incomeCategories, editing?.category)}
        selectedId={draft.categoryId}
        emptyText="ยังไม่มีหมวดรายรับ"
        onSelect={(categoryId) => update('categoryId', categoryId)}
      />
      <TitleField label="ชื่อรายการประจำ" value={draft.title} onChange={(title) => update('title', title)} />
      {members.length > 1 && (
        <fieldset>
          <legend className="mb-2 text-label">รายรับของใคร</legend>
          <div className="grid grid-cols-2 gap-2">
            {members.map((member) => (
              <button key={member.id} type="button" aria-pressed={draft.ownerId === member.id} onClick={() => update('ownerId', member.id)} className={chipClass}>
                <span className="flex min-w-0 items-center justify-center gap-2">
                  <MemberMark slot={member.slot} />
                  <span className="min-w-0 truncate">{member.displayName}</span>
                </span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <DueField
        dueDay={draft.dueDay}
        dueMonth={draft.dueMonth}
        yearly={yearly}
        onDueDayChange={(dueDay) => update('dueDay', dueDay)}
        onDueMonthChange={(dueMonth) => update('dueMonth', dueMonth)}
      />
      {editing && (
        <StopOrDelete
          id={editing.id}
          stopped={editing.stopped}
          edited={edited}
          countedIn="รายรับประจำ"
          busy={busy}
          deleting={deleting}
          onStoppedChange={(stopped) => void send('PATCH', `/recurring-entries/${editing.id}`, { stopped })}
          onDeletingChange={setDeleting}
          onDeleted={onChanged}
        />
      )}
      <SaveBar error={error} hint={missing ?? 'ตรวจจำนวนเงินแล้วกดบันทึก'} busy={busy} disabled={missing !== null || busy || deleting} />
    </form>
  );
}
