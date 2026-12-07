'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { PlusIcon } from '@/components/icons';
import { smallPrimaryButtonClass } from '@/components/page-parts';
import { SidePanel } from '@/components/side-panel';
import type { ApiResult } from '@/lib/api-result';
import { callApi } from '@/lib/browser-api';
import { type EntryFormChoices, loadEntryFormChoices } from '@/lib/entry-form-choices';
import { RecurringEntryForm } from './recurring-entry-form';

const browserGet = <T,>(path: string) => callApi<T>('GET', path);

export function AddRecurringEntryButton() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const timesOpened = useRef(0);
  const shownKey = useRef<number | null>(null);
  const [panelKey, setPanelKey] = useState<number | null>(null);
  const [choices, setChoices] = useState<ApiResult<EntryFormChoices> | null>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (panelKey !== null && element && !element.open) element.showModal();
  }, [panelKey]);

  const close = useCallback(() => {
    shownKey.current = null;
    dialog.current?.close();
    setPanelKey(null);
    opener.current?.focus();
  }, []);

  function open(openedBy: HTMLElement) {
    timesOpened.current += 1;
    const key = timesOpened.current;
    shownKey.current = key;
    opener.current = openedBy;
    setChoices(null);
    setPanelKey(key);
    void loadEntryFormChoices(browserGet).then((loaded) => {
      if (shownKey.current === key) setChoices(loaded);
    });
  }

  return (
    <>
      <button type="button" onClick={(event) => open(event.currentTarget)} className={smallPrimaryButtonClass}>
        <PlusIcon className="size-4" />
        เพิ่มรายการประจำ
      </button>
      <SidePanel
        dialogRef={dialog}
        titleId={titleId}
        title="เพิ่มรายการประจำ"
        shown={panelKey !== null}
        onDismiss={close}
        onClosed={() => {
          if (shownKey.current !== null) close();
        }}
      >
        {choices === null ? (
          <p role="status" className="text-body text-ink-2">
            กำลังโหลด…
          </p>
        ) : !choices.ok ? (
          <p role="alert" className="text-body text-over">
            {choices.message}
          </p>
        ) : (
          <RecurringEntryForm
            key={panelKey}
            expenseCategories={choices.data.expenseCategories}
            members={choices.data.members}
            viewerId={choices.data.viewerId}
            onSaved={() => {
              close();
              router.refresh();
            }}
          />
        )}
      </SidePanel>
    </>
  );
}
