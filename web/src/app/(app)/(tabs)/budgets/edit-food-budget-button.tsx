'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { secondaryButtonClass } from '@/components/page-parts';
import { SidePanel } from '@/components/side-panel';
import type { MemberFoodBudget } from '@/lib/api';
import { satangToBahtText } from '@/lib/money';
import { cn } from '@/lib/utils';
import { SetBudgetForm } from './set-budget-form';

export function EditFoodBudgetButton({ row, className }: { row: Pick<MemberFoodBudget, 'member' | 'budgetSatang'>; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const open = useRef(false);
  const [shown, setShown] = useState(false);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (shown && element && !element.open) element.showModal();
  }, [shown]);

  const close = useCallback(() => {
    open.current = false;
    dialog.current?.close();
    setShown(false);
    opener.current?.focus();
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={(event) => {
          open.current = true;
          opener.current = event.currentTarget;
          setShown(true);
        }}
        className={cn(secondaryButtonClass, className)}
      >
        {row.budgetSatang === null ? 'ตั้งงบค่ากิน' : 'แก้งบ'}
      </button>
      <SidePanel
        dialogRef={dialog}
        titleId={titleId}
        title={`งบค่ากินของ${row.member.displayName}`}
        shown={shown}
        onDismiss={close}
        onClosed={() => {
          if (open.current) close();
        }}
      >
        <SetBudgetForm
          memberId={row.member.id}
          memberName={row.member.displayName}
          currentBudget={row.budgetSatang === null ? '' : satangToBahtText(row.budgetSatang)}
          onSaved={close}
        />
      </SidePanel>
    </>
  );
}
