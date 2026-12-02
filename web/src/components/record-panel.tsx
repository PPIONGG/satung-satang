'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { RecordEntryForm } from '@/app/(app)/entries/new/record-entry-form';
import { SidePanel } from '@/components/side-panel';
import { pageAfterRecording } from '@/lib/after-recording';
import type { Entry } from '@/lib/api';
import type { ApiResult } from '@/lib/api-result';
import { callApi } from '@/lib/browser-api';
import { type EntryFormChoices, loadEntryFormChoices } from '@/lib/entry-form-choices';

interface RecordPanelControls {
  openRecord: (opener: HTMLElement) => void;
  openEdit: (entry: Entry, opener: HTMLElement) => void;
}

const RecordPanelContext = createContext<RecordPanelControls | null>(null);

export function useRecordPanel(): RecordPanelControls {
  const controls = useContext(RecordPanelContext);
  if (!controls) throw new Error('useRecordPanel must be used inside RecordPanelProvider');
  return controls;
}

type OpenPanel = { mode: 'record'; key: number } | { mode: 'edit'; key: number; entry: Entry };

type PanelState = { mode: 'closed' } | OpenPanel;

const browserGet = <T,>(path: string) => callApi<T>('GET', path);

export function RecordPanelProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const timesOpened = useRef(0);
  const shownKey = useRef<number | null>(null);
  const [panel, setPanel] = useState<PanelState>({ mode: 'closed' });
  const [choices, setChoices] = useState<ApiResult<EntryFormChoices> | null>(null);
  const [panelPathname, setPanelPathname] = useState(pathname);

  if (panelPathname !== pathname) {
    setPanelPathname(pathname);
    if (panel.mode !== 'closed') setPanel({ mode: 'closed' });
  }

  const open = useCallback((show: (key: number) => OpenPanel, openedBy: HTMLElement) => {
    timesOpened.current += 1;
    const key = timesOpened.current;
    shownKey.current = key;
    opener.current = openedBy;
    setChoices(null);
    setPanel(show(key));
    void loadEntryFormChoices(browserGet).then((loaded) => {
      if (shownKey.current === key) setChoices(loaded);
    });
  }, []);

  const controls = useMemo<RecordPanelControls>(
    () => ({
      openRecord: (openedBy) => open((key) => ({ mode: 'record', key }), openedBy),
      openEdit: (entry, openedBy) => open((key) => ({ mode: 'edit', key, entry }), openedBy),
    }),
    [open],
  );

  useEffect(() => {
    const element = dialog.current;
    if (panel.mode === 'closed') {
      shownKey.current = null;
      if (element?.open) element.close();
    } else if (element && !element.open) {
      element.showModal();
    }
  }, [panel]);

  const close = useCallback(() => {
    shownKey.current = null;
    dialog.current?.close();
    setPanel({ mode: 'closed' });
    opener.current?.focus();
  }, []);

  function saved(shown: OpenPanel, entry: Entry) {
    const stillShown = shownKey.current === shown.key;
    if (stillShown) close();
    const next = stillShown && shown.mode === 'record' ? pageAfterRecording(pathname, entry) : null;
    if (next) router.replace(next, { scroll: false });
    router.refresh();
  }

  const title = panel.mode === 'edit' ? 'แก้ไขรายการ' : 'บันทึกรายการ';

  return (
    <RecordPanelContext.Provider value={controls}>
      {children}
      <SidePanel
        dialogRef={dialog}
        titleId="record-panel-title"
        title={title}
        shown={panel.mode !== 'closed'}
        onDismiss={close}
        onClosed={() => {
          if (shownKey.current !== null) close();
        }}
      >
        {panel.mode !== 'closed' &&
          (choices === null ? (
            <p role="status" className="text-body text-ink-2">
              กำลังโหลด…
            </p>
          ) : !choices.ok ? (
            <p role="alert" className="text-body text-over">
              {choices.message}
            </p>
          ) : (
            <RecordEntryForm
              key={panel.key}
              {...choices.data}
              editing={panel.mode === 'edit' ? panel.entry : undefined}
              onSaved={(entry) => saved(panel, entry)}
            />
          ))}
      </SidePanel>
    </RecordPanelContext.Provider>
  );
}
