'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { PlusIcon } from '@/components/icons';
import { MemberMark } from '@/components/member-mark';
import { cardClass, smallPrimaryButtonClass } from '@/components/page-parts';
import { SidePanel } from '@/components/side-panel';
import type { FixedCosts, RecurringEntry } from '@/lib/api';
import type { ApiResult } from '@/lib/api-result';
import { callApi } from '@/lib/browser-api';
import { type EntryFormChoices, loadEntryFormChoices } from '@/lib/entry-form-choices';
import { noRecurringEntriesNoteOf, recurringEntriesByStopped, recurringEntryLabelOf, recurringEntryNotesOf } from '@/lib/fixed-costs';
import { formatBaht } from '@/lib/format';
import { cn } from '@/lib/utils';
import { BudgetsCard } from './budgets-card';
import { RecurringEntryForm } from './recurring-entry-form';

const browserGet = <T,>(path: string) => callApi<T>('GET', path);

type OpenPanel = { key: number; editing?: RecurringEntry };

export function RecurringEntriesCard({ budgets, recurringEntries }: Pick<FixedCosts, 'budgets' | 'recurringEntries'>) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const timesOpened = useRef(0);
  const shownKey = useRef<number | null>(null);
  const [panel, setPanel] = useState<OpenPanel | null>(null);
  const [choices, setChoices] = useState<ApiResult<EntryFormChoices> | null>(null);
  const titleId = useId();
  const headingId = useId();
  const stoppedHeadingId = useId();
  const { inUse, stopped } = recurringEntriesByStopped(recurringEntries);
  const noRecurringEntriesNote = noRecurringEntriesNoteOf({ budgets, recurringEntries });

  useEffect(() => {
    const element = dialog.current;
    if (panel !== null && element && !element.open) element.showModal();
  }, [panel]);

  const close = useCallback(() => {
    shownKey.current = null;
    dialog.current?.close();
    setPanel(null);
    opener.current?.focus();
  }, []);

  function open(openedBy: HTMLElement, editing?: RecurringEntry) {
    timesOpened.current += 1;
    const key = timesOpened.current;
    shownKey.current = key;
    opener.current = openedBy;
    setChoices(null);
    setPanel({ key, editing });
    void loadEntryFormChoices(browserGet).then((loaded) => {
      if (shownKey.current === key) setChoices(loaded);
    });
  }

  const rowOf = (recurringEntry: RecurringEntry) => (
    <li key={recurringEntry.id} className="border-b border-line last:border-b-0">
      <button
        type="button"
        aria-label={recurringEntryLabelOf(recurringEntry)}
        onClick={(event) => open(event.currentTarget, recurringEntry)}
        className="-mx-2 flex w-[calc(100%+var(--spacing)*4)] flex-col gap-1 rounded-tile px-2 py-3 text-left hover:bg-btn-off"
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

  return (
    <>
      <BudgetsCard budgets={budgets} rowOf={rowOf} />
      <section aria-labelledby={headingId} className={cn(cardClass, 'flex min-w-0 flex-col gap-3 p-4 sm:p-5')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id={headingId} className="text-section-title">
            รายการประจำ
          </h2>
          <button type="button" onClick={(event) => open(event.currentTarget)} className={smallPrimaryButtonClass}>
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
          title={panel?.editing ? 'แก้ไขรายการประจำ' : 'เพิ่มรายการประจำ'}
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
            <RecurringEntryForm
              key={panel.key}
              expenseCategories={choices.data.expenseCategories}
              members={choices.data.members}
              viewerId={choices.data.viewerId}
              editing={panel.editing}
              onChanged={() => {
                close();
                router.refresh();
              }}
              onGone={() => router.refresh()}
            />
          )}
        </SidePanel>
      </section>
    </>
  );
}
