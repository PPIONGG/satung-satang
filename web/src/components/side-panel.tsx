'use client';

import type { RefObject } from 'react';
import { CloseIcon } from '@/components/icons';
import { closeButtonClass } from '@/components/page-parts';

export function SidePanel({
  dialogRef,
  titleId,
  title,
  shown,
  onDismiss,
  onClosed,
  children,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  titleId: string;
  title: string;
  shown: boolean;
  onDismiss: () => void;
  onClosed: () => void;
  children: React.ReactNode;
}) {
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      onClose={onClosed}
      className="m-0 mt-auto h-[calc(100dvh-var(--spacing-safe-top)-var(--spacing-gutter))] max-h-none w-full max-w-none overflow-y-auto rounded-t-card border-2 border-b-0 border-line bg-paper text-ink backdrop:bg-scrim sm:mt-0 sm:ml-auto sm:h-dvh sm:max-w-form sm:rounded-none sm:rounded-l-card sm:border-r-0 sm:border-b-2"
    >
      {shown && (
        <div className="flex min-h-full flex-col gap-section bg-inherit px-gutter pt-section">
          <header className="flex items-center justify-between gap-3">
            <h2 id={titleId} className="text-screen-title">
              {title}
            </h2>
            <button type="button" aria-label="ปิด" onClick={onDismiss} className={closeButtonClass}>
              <CloseIcon />
            </button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}
