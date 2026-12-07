'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { PlusIcon } from '@/components/icons';
import { MemberMark } from '@/components/member-mark';
import { cardClass, chipClass, smallPrimaryButtonClass } from '@/components/page-parts';
import { SidePanel } from '@/components/side-panel';
import type { FixedCosts, MemberWithSlot, RecurringEntry, RecurringEntryType, RecurringIncome } from '@/lib/api';
import type { ApiResult } from '@/lib/api-result';
import { callApi } from '@/lib/browser-api';
import { type EntryFormChoices, loadEntryFormChoices } from '@/lib/entry-form-choices';
import {
  noRecurringEntriesNoteOf,
  recurringEntriesByStopped,
  recurringEntryLabelOf,
  recurringEntryNotesOf,
  recurringIncomeLabelOf,
  recurringIncomeNotesOf,
} from '@/lib/fixed-costs';
import { formatBaht } from '@/lib/format';
import { cn } from '@/lib/utils';
import { BudgetsCard } from './budgets-card';
import { RecurringEntryForm } from './recurring-entry-form';
import { RecurringIncomeForm } from './recurring-income-form';

const browserGet = <T,>(path: string) => callApi<T>('GET', path);

type Opened = { type: RecurringEntryType; editing?: undefined } | { type: 'EXPENSE'; editing: RecurringEntry } | { type: 'INCOME'; editing: RecurringIncome };

type OpenPanel = { key: number; opened: Opened };

const TYPES: { value: RecurringEntryType; label: string }[] = [
  { value: 'EXPENSE', label: 'รายจ่าย' },
  { value: 'INCOME', label: 'รายรับ' },
];

const rowButtonClass = '-mx-2 flex w-[calc(100%+var(--spacing)*4)] flex-col gap-1 rounded-tile px-2 py-3 text-left hover:bg-btn-off';

export function RecurringEntriesCard({
  budgets,
  recurringEntries,
  recurringIncomes,
  members,
}: Pick<FixedCosts, 'budgets' | 'recurringEntries' | 'recurringIncomes'> & { members: MemberWithSlot[] }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const timesOpened = useRef(0);
  const shownKey = useRef<number | null>(null);
  const [panel, setPanel] = useState<OpenPanel | null>(null);
  const [saving, setSaving] = useState(false);
  const [choices, setChoices] = useState<ApiResult<EntryFormChoices> | null>(null);
  const titleId = useId();
  const headingId = useId();
  const stoppedHeadingId = useId();
  const incomeHeadingId = useId();
  const stoppedIncomeHeadingId = useId();
  const incomes = recurringEntriesByStopped(recurringIncomes);
  const { inUse, stopped } = recurringEntriesByStopped(recurringEntries);
  const noRecurringEntriesNote = noRecurringEntriesNoteOf({ budgets, recurringEntries });

  useEffect(() => {
    const element = dialog.current;
    if (panel !== null && element && !element.open) element.showModal();
  }, [panel]);

  function close() {
    shownKey.current = null;
    dialog.current?.close();
    setPanel(null);
    opener.current?.focus();
  }

  function open(openedBy: HTMLElement, opened: Opened) {
    timesOpened.current += 1;
    const key = timesOpened.current;
    shownKey.current = key;
    opener.current = openedBy;
    setChoices(null);
    setSaving(false);
    setPanel({ key, opened });
    void loadEntryFormChoices(browserGet).then((loaded) => {
      if (shownKey.current === key) setChoices(loaded);
    });
  }

  const changed = () => {
    close();
    router.refresh();
  };

  const rowOf = (recurringEntry: RecurringEntry) => (
    <li key={recurringEntry.id} className="border-b border-line last:border-b-0">
      <button
        type="button"
        aria-label={recurringEntryLabelOf(recurringEntry)}
        onClick={(event) => open(event.currentTarget, { type: 'EXPENSE', editing: recurringEntry })}
        className={rowButtonClass}
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 text-body font-semibold wrap-anywhere">{recurringEntry.title}</span>
          <span className="money shrink-0 text-figure-sm">{formatBaht(recurringEntry.perCycleSatang)}</span>
        </span>
        <span className="text-caption text-ink-2">{recurringEntryNotesOf(recurringEntry).join(' · ')}</span>
        {recurringEntry.shares.length > 1 && (
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            {recurringEntry.shares.map((share) => (
              <span key={share.member.id} className="flex items-center gap-2 text-caption">
                <MemberMark slot={share.member.slot} />
                <span className="money">{formatBaht(share.perCycleSatang)}</span>
              </span>
            ))}
          </span>
        )}
      </button>
    </li>
  );

  const incomeRowOf = (recurringIncome: RecurringIncome) => (
    <li key={recurringIncome.id} className="border-b border-line last:border-b-0">
      <button
        type="button"
        aria-label={recurringIncomeLabelOf(recurringIncome)}
        onClick={(event) => open(event.currentTarget, { type: 'INCOME', editing: recurringIncome })}
        className={rowButtonClass}
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="flex min-w-0 items-center gap-2 text-body font-semibold">
            <MemberMark slot={recurringIncome.owner.slot} />
            <span className="min-w-0 wrap-anywhere">{recurringIncome.title}</span>
          </span>
          <span className="money shrink-0 text-figure-sm">{formatBaht(recurringIncome.perCycleSatang)}</span>
        </span>
        <span className="text-caption text-ink-2">{recurringIncomeNotesOf(recurringIncome).join(' · ')}</span>
      </button>
    </li>
  );

  return (
    <>
      <section aria-labelledby={incomeHeadingId} className={cn(cardClass, 'flex min-w-0 flex-col gap-3 p-4 sm:p-5')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id={incomeHeadingId} className="text-section-title">
            รายรับประจำ
          </h2>
          <button type="button" onClick={(event) => open(event.currentTarget, { type: 'INCOME' })} className={smallPrimaryButtonClass}>
            <PlusIcon className="size-4" />
            เพิ่มรายรับประจำ
          </button>
        </div>
        {recurringIncomes.length === 0 && (
          <p className="text-body text-ink-2">ยังไม่มีรายรับประจำ เพิ่มรายรับที่เข้าทุกรอบบัญชี เช่น เงินเดือน เพื่อดูเหลือตามแผนของแต่ละคน</p>
        )}
        {incomes.inUse.length > 0 && <ul className="flex flex-col">{incomes.inUse.map(incomeRowOf)}</ul>}
        {incomes.stopped.length > 0 && (
          <section aria-labelledby={stoppedIncomeHeadingId} className="flex flex-col gap-1 border-t-2 border-line pt-3">
            <h3 id={stoppedIncomeHeadingId} className="text-label text-ink-2">
              หยุดแล้ว ไม่ถูกนับในรายรับประจำ
            </h3>
            <ul className="flex flex-col">{incomes.stopped.map(incomeRowOf)}</ul>
          </section>
        )}
      </section>
      <BudgetsCard budgets={budgets} rowOf={rowOf} />
      <section aria-labelledby={headingId} className={cn(cardClass, 'flex min-w-0 flex-col gap-3 p-4 sm:p-5')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id={headingId} className="text-section-title">
            รายการประจำ
          </h2>
          <button type="button" onClick={(event) => open(event.currentTarget, { type: 'EXPENSE' })} className={smallPrimaryButtonClass}>
            <PlusIcon className="size-4" />
            เพิ่มรายการประจำ
          </button>
        </div>
        {noRecurringEntriesNote !== null && <p className="text-body text-ink-2">{noRecurringEntriesNote}</p>}
        {inUse.length > 0 && <ul className="flex flex-col">{inUse.map(rowOf)}</ul>}
        {stopped.length > 0 && (
          <section aria-labelledby={stoppedHeadingId} className="flex flex-col gap-1 border-t-2 border-line pt-3">
            <h3 id={stoppedHeadingId} className="text-label text-ink-2">
              หยุดแล้ว ไม่ถูกนับในค่าใช้จ่ายคงที่
            </h3>
            <ul className="flex flex-col">{stopped.map(rowOf)}</ul>
          </section>
        )}
        <SidePanel
          dialogRef={dialog}
          titleId={titleId}
          title={panel?.opened.editing ? 'แก้ไขรายการประจำ' : 'เพิ่มรายการประจำ'}
          shown={panel !== null}
          onDismiss={close}
          onClosed={() => {
            if (shownKey.current !== null) close();
          }}
        >
          {panel === null ? null : choices === null ? (
            <p role="status" className="text-body text-ink-2">
              กำลังโหลด…
            </p>
          ) : !choices.ok ? (
            <p role="alert" className="text-body text-over">
              {choices.message}
            </p>
          ) : (
            <div className="flex flex-1 flex-col gap-section bg-inherit">
              {panel.opened.editing === undefined && (
                <fieldset>
                  <legend className="mb-2 text-label">ประเภท</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {TYPES.map((type) => (
                      <button
                        key={type.value}
                        type="button"
                        aria-pressed={panel.opened.type === type.value}
                        disabled={saving}
                        onClick={() => setPanel({ key: panel.key, opened: { type: type.value } })}
                        className={chipClass}
                      >
                        {type.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
              {panel.opened.type === 'INCOME' ? (
                <RecurringIncomeForm
                  key={`income-${panel.key}`}
                  incomeCategories={choices.data.incomeCategories}
                  members={members}
                  viewerId={choices.data.viewerId}
                  editing={panel.opened.editing}
                  onChanged={changed}
                  onBusyChange={setSaving}
                  onGone={() => router.refresh()}
                />
              ) : (
                <RecurringEntryForm
                  key={`expense-${panel.key}`}
                  expenseCategories={choices.data.expenseCategories}
                  members={choices.data.members}
                  viewerId={choices.data.viewerId}
                  editing={panel.opened.editing}
                  onChanged={changed}
                  onBusyChange={setSaving}
                  onGone={() => router.refresh()}
                />
              )}
            </div>
          )}
        </SidePanel>
      </section>
    </>
  );
}
