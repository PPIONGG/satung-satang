'use client';

import { useRouter } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { BudgetBar } from '@/components/charts/budget-bar';
import { MemberMark } from '@/components/member-mark';
import { cardClass, secondaryButtonClass } from '@/components/page-parts';
import { SidePanel } from '@/components/side-panel';
import type { ChartColour } from '@/components/charts/chart-colour';
import type { BudgetStatus, CategoryBudget, CategoryChoice, MemberWithSlot } from '@/lib/api';
import { lineMessage } from '@/lib/food-pace';
import { formatBaht } from '@/lib/format';
import { memberColours, memberSlotOf } from '@/lib/member-slot';
import { cn } from '@/lib/utils';
import { BudgetPanelForm } from './budget-panel-form';

type PanelContent = { mode: 'add' } | { mode: 'edit'; budget: CategoryBudget };

export function OtherBudgets({
  budgets,
  household,
  choices,
  changeable,
}: {
  budgets: CategoryBudget[];
  household: MemberWithSlot[];
  choices: CategoryChoice[];
  changeable: boolean;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const shown = useRef(false);
  const timesOpened = useRef(0);
  const [panel, setPanel] = useState<(PanelContent & { key: number }) | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (panel === null) {
      if (element?.open) element.close();
    } else if (element && !element.open) {
      element.showModal();
    }
  }, [panel]);

  function open(content: PanelContent, openedBy: HTMLElement) {
    timesOpened.current += 1;
    shown.current = true;
    opener.current = openedBy;
    setPanel({ ...content, key: timesOpened.current });
  }

  const close = useCallback(() => {
    shown.current = false;
    dialog.current?.close();
    setPanel(null);
    opener.current?.focus();
  }, []);

  function changed() {
    close();
    router.refresh();
  }

  return (
    <section aria-labelledby="other-budgets-title" className="flex flex-col gap-3">
      <h2 id="other-budgets-title" className="text-section-title">
        งบหมวดอื่น
      </h2>
      {budgets.length === 0 ? (
        <p className="text-body text-ink-2">ยังไม่มีงบของหมวดอื่นในรอบบัญชีนี้</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {budgets.map((budget) => (
            <OtherBudgetCard
              key={budget.category.id}
              budget={budget}
              household={household}
              onEdit={changeable ? (openedBy) => open({ mode: 'edit', budget }, openedBy) : undefined}
            />
          ))}
        </ul>
      )}
      {changeable ? (
        <button
          type="button"
          onClick={(event) => open({ mode: 'add' }, event.currentTarget)}
          className={cn(secondaryButtonClass, 'self-start')}
        >
          เพิ่มงบ
        </button>
      ) : (
        <p className="text-caption text-ink-2">รอบบัญชีที่จบแล้วแก้งบไม่ได้</p>
      )}

      <SidePanel
        dialogRef={dialog}
        titleId="budget-panel-title"
        title={panel?.mode === 'edit' ? `แก้งบ${panel.budget.category.name}` : 'เพิ่มงบ'}
        shown={panel !== null}
        onDismiss={close}
        onClosed={() => {
          if (shown.current) close();
        }}
      >
        {panel !== null && (
          <BudgetPanelForm
            key={panel.key}
            editing={panel.mode === 'edit' ? panel.budget : null}
            household={household}
            choices={choices}
            onChanged={changed}
          />
        )}
      </SidePanel>
    </section>
  );
}

function OtherBudgetCard({
  budget,
  household,
  onEdit,
}: {
  budget: CategoryBudget;
  household: MemberWithSlot[];
  onEdit?: (openedBy: HTMLElement) => void;
}) {
  const { category } = budget;
  return (
    <li className={cn(cardClass, 'relative flex min-w-0 flex-col gap-3 p-4 has-[button:hover]:bg-paper sm:p-5')}>
      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
        {onEdit ? (
          <button
            type="button"
            aria-label={`แก้งบ${category.name}`}
            onClick={(event) => onEdit(event.currentTarget)}
            className="text-left text-section-title after:absolute after:inset-0 after:rounded-card"
          >
            {category.name}
          </button>
        ) : (
          <span className="text-section-title">{category.name}</span>
        )}
        {category.hidden && <span className="text-caption text-ink-2">หมวดนี้ซ่อนอยู่</span>}
      </span>
      {budget.scope === 'HOUSEHOLD' ? (
        <BudgetLine
          label="ทั้งบ้าน"
          description={`งบ${category.name}ของทั้งบ้าน`}
          status={budget.household}
          colour="category-bar"
        />
      ) : (
        budget.members.map((row) => {
          const slot = memberSlotOf(household, row.member.id);
          return (
            <BudgetLine
              key={row.member.id}
              label={
                <>
                  <MemberMark slot={slot} />
                  {row.member.displayName}
                </>
              }
              description={`งบ${category.name}ของ${row.member.displayName}`}
              status={row}
              colour={memberColours(slot).bar}
            />
          );
        })
      )}
    </li>
  );
}

function BudgetLine({
  label,
  description,
  status,
  colour,
}: {
  label: ReactNode;
  description: string;
  status: BudgetStatus;
  colour: ChartColour;
}) {
  const line = lineMessage(status);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="flex items-center gap-2 text-body">{label}</span>
        <span className="money text-caption text-ink-2">
          ใช้ไป {formatBaht(status.spentSatang)} จาก {formatBaht(status.budgetSatang)}
        </span>
      </div>
      <BudgetBar
        description={description}
        budgetSatang={status.budgetSatang}
        spentSatang={status.spentSatang}
        expectedSpentSatang={status.expectedSpentSatang ?? undefined}
        colour={colour}
        showsWord={false}
      />
      {status.overBudgetSatang !== null ? (
        <span className="money text-label font-semibold text-over">เกินงบ {formatBaht(status.overBudgetSatang)}</span>
      ) : (
        <span className="money text-label text-ink-2">เหลือ {formatBaht(status.remainingSatang)}</span>
      )}
      {line && !status.overBudget && <span className={cn('text-label', line.over ? 'font-semibold text-over' : 'text-ink-2')}>{line.text}</span>}
      {status.dailyAllowanceSatang !== null && (
        <span className="money text-caption text-ink-2">
          งบต่อวัน {formatBaht(status.dailyAllowanceSatang)}
          {status.remainingDailyAllowanceSatang !== null && ` · ใช้ได้วันละ ${formatBaht(status.remainingDailyAllowanceSatang)}`}
        </span>
      )}
    </div>
  );
}
