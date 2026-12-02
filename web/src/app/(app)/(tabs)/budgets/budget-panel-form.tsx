'use client';

import { type FormEvent, useState } from 'react';
import { MemberMark } from '@/components/member-mark';
import { chipClass, confirmDangerButtonClass, dangerButtonClass, fieldBoxClass, fieldBoxInputClass, secondaryButtonClass } from '@/components/page-parts';
import { PrimaryButton } from '@/components/primary-button';
import type { CategoryBudget, CategoryChoice, MemberWithSlot } from '@/lib/api';
import { callApi } from '@/lib/browser-api';
import { budgetMembersOf } from '@/lib/budget-form';
import { satangToBahtText } from '@/lib/money';
import { cn } from '@/lib/utils';

const ALREADY_REMOVED = 'BUDGET_NOT_FOUND';

function startingAmounts(household: MemberWithSlot[], editing: CategoryBudget | null): Record<string, string> {
  return Object.fromEntries(
    household.map((member) => {
      const budget = editing?.members.find((row) => row.member.id === member.id);
      return [member.id, budget ? satangToBahtText(budget.budgetSatang) : ''];
    }),
  );
}

export function BudgetPanelForm({
  editing,
  household,
  choices,
  onChanged,
}: {
  editing: CategoryBudget | null;
  household: MemberWithSlot[];
  choices: CategoryChoice[];
  onChanged: () => void;
}) {
  const [categoryId, setCategoryId] = useState<string | null>(editing?.category.id ?? null);
  const [amounts, setAmounts] = useState(() => startingAmounts(household, editing));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hidden = editing?.category.hidden ?? false;
  const members = budgetMembersOf(amounts);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || categoryId === null || members.length === 0) return;
    setBusy(true);
    setError(null);
    const result = await callApi<unknown>('PUT', `/budgets/${categoryId}`, { members });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onChanged();
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-section pb-section">
      {editing === null && (
        <fieldset>
          <legend className="mb-2 text-label">หมวด</legend>
          {choices.length === 0 ? (
            <p className="text-body text-ink-2">ทุกหมวดรายจ่ายมีงบแล้ว</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {choices.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={categoryId === category.id}
                  onClick={() => {
                    setCategoryId(category.id);
                    setError(null);
                  }}
                  className={chipClass}
                >
                  {category.name}
                </button>
              ))}
            </div>
          )}
        </fieldset>
      )}

      {hidden && <p className="text-body text-ink-2">หมวดนี้ซ่อนอยู่ แก้งบไม่ได้ แต่ลบงบได้</p>}

      <fieldset disabled={hidden} className="flex flex-col gap-3">
        <legend className="text-label">งบต่อรอบบัญชีของแต่ละคน</legend>
        <p className="text-caption text-ink-2">เว้นว่างไว้ถ้าไม่ตั้งงบให้คนนั้น</p>
        {household.map((member) => (
          <label key={member.id} className="flex flex-col gap-2">
            <span className="flex items-center gap-2 text-label">
              <MemberMark slot={member.slot} />
              งบของ{member.displayName}
            </span>
            <span className={fieldBoxClass}>
              <span className="text-ink-2">฿</span>
              <input
                inputMode="decimal"
                autoComplete="off"
                placeholder="ไม่ตั้งงบ"
                value={amounts[member.id] ?? ''}
                onChange={(event) => {
                  const amount = event.target.value;
                  setAmounts((current) => ({ ...current, [member.id]: amount }));
                  setError(null);
                }}
                className={cn(fieldBoxInputClass, 'money text-figure-md')}
              />
            </span>
          </label>
        ))}
      </fieldset>

      {error && (
        <p role="alert" className="text-body text-over">
          {error}
        </p>
      )}

      {!hidden && (
        <PrimaryButton type="submit" disabled={busy || categoryId === null || members.length === 0}>
          {busy ? 'กำลังบันทึก…' : 'บันทึกงบ'}
        </PrimaryButton>
      )}

      {editing && <RemoveBudget categoryId={editing.category.id} onRemoved={onChanged} />}
    </form>
  );
}

function RemoveBudget({ categoryId, onRemoved }: { categoryId: string; onRemoved: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await callApi<undefined>('DELETE', `/budgets/${categoryId}`);
    if (result.ok || result.code === ALREADY_REMOVED) {
      onRemoved();
      return;
    }
    setError(result.message);
    setBusy(false);
  }

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className={dangerButtonClass}>
        ลบงบ
      </button>
    );
  }

  return (
    <div role="group" aria-label="ยืนยันการลบงบ" className="flex flex-col gap-2">
      <p className="text-body">ลบงบของหมวดนี้ตั้งแต่รอบบัญชีนี้ รอบที่จบแล้วยังเห็นงบเดิม</p>
      {error && (
        <p role="alert" className="text-body text-over">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setConfirming(false);
            setError(null);
          }}
          className={cn(secondaryButtonClass, 'flex-1')}
        >
          ยกเลิก
        </button>
        <button type="button" disabled={busy} onClick={remove} className={cn(confirmDangerButtonClass, 'flex-1')}>
          {busy ? 'กำลังลบ…' : 'ยืนยันลบ'}
        </button>
      </div>
    </div>
  );
}
