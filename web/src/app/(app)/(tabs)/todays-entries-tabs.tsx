'use client';

import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { MemberMark } from '@/components/member-mark';
import { chipClass } from '@/components/page-parts';
import type { Entry, HouseholdMember } from '@/lib/api';
import { entryKindLabel } from '@/lib/entry-types';
import { formatBaht } from '@/lib/format';
import type { MemberSlot } from '@/lib/member-slot';
import { tabAfterKey } from '@/lib/tab-keys';
import { cn } from '@/lib/utils';

export interface TodayTab {
  member: HouseholdMember;
  slot: MemberSlot | null;
  entries: Entry[];
}

export function TodaysEntriesTabs({ tabs }: { tabs: TodayTab[] }) {
  const [selected, setSelected] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const idPrefix = useId();
  const tabId = (index: number) => `${idPrefix}-tab-${index}`;
  const panelId = `${idPrefix}-panel`;
  const current = tabs[selected];

  function onKeyDown(event: React.KeyboardEvent) {
    const next = tabAfterKey(selected, event.key, tabs.length);
    if (next === null) return;
    event.preventDefault();
    setSelected(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label="รายการวันนี้ของใคร" className="flex gap-2" onKeyDown={onKeyDown}>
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
            <span className="money text-caption">
              <span className="sr-only"> </span>
              {tab.entries.length}
              <span className="sr-only"> รายการ</span>
            </span>
          </button>
        ))}
      </div>

      <div role="tabpanel" id={panelId} aria-labelledby={tabId(selected)}>
        {current.entries.length === 0 ? (
          <p className="py-2 text-body text-ink-2">วันนี้ยังไม่มีรายการของ{current.member.displayName}</p>
        ) : (
          <ul className="flex flex-col">
            {current.entries.map((entry) => (
              <li key={entry.id} className="border-b border-line last:border-b-0">
                <Link
                  href={`/entries/${entry.id}`}
                  className="flex items-baseline justify-between gap-3 py-3 hover:bg-paper"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-body">{entry.title}</span>
                    <span className="text-caption text-ink-2">{entryKindLabel(entry)}</span>
                  </span>
                  <span className="money shrink-0 text-figure-sm">{formatBaht(entry.totalSatang)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
