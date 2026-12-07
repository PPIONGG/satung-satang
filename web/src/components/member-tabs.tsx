'use client';

import { type ReactNode, useId, useRef, useState } from 'react';
import { MemberMark } from '@/components/member-mark';
import { chipClass } from '@/components/page-parts';
import type { HouseholdMember } from '@/lib/api';
import type { MemberSlot } from '@/lib/member-slot';
import { tabAfterKey } from '@/lib/tab-keys';
import { cn } from '@/lib/utils';

export interface MemberTab {
  member: HouseholdMember;
  slot: MemberSlot | null;
  badge?: ReactNode;
}

export function MemberTabs({
  tabs,
  label,
  className,
  children,
}: {
  tabs: readonly MemberTab[];
  label: string;
  className?: string;
  children: (selected: number) => ReactNode;
}) {
  const [selected, setSelected] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const idPrefix = useId();
  const tabId = (index: number) => `${idPrefix}-tab-${index}`;
  const panelId = `${idPrefix}-panel`;

  function onKeyDown(event: React.KeyboardEvent) {
    const next = tabAfterKey(selected, event.key, tabs.length);
    if (next === null) return;
    event.preventDefault();
    setSelected(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div role="tablist" aria-label={label} className="flex gap-2" onKeyDown={onKeyDown}>
        {tabs.map((tab, index) => (
          <button
            key={tab.member.id}
            ref={(button) => {
              tabRefs.current[index] = button;
            }}
            id={tabId(index)}
            type="button"
            role="tab"
            aria-selected={index === selected}
            aria-controls={panelId}
            tabIndex={index === selected ? 0 : -1}
            onClick={() => setSelected(index)}
            className={cn(chipClass, 'gap-2')}
          >
            <MemberMark slot={tab.slot} />
            {tab.member.displayName}
            {tab.badge}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={panelId} aria-labelledby={tabId(selected)}>
        {children(selected)}
      </div>
    </div>
  );
}
