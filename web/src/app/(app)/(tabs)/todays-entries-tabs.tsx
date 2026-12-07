'use client';

import Link from 'next/link';
import { MemberTabs } from '@/components/member-tabs';
import type { Entry, HouseholdMember } from '@/lib/api';
import { entryKindLabel } from '@/lib/entry-types';
import { formatBaht } from '@/lib/format';
import type { MemberSlot } from '@/lib/member-slot';

export interface TodayTab {
  member: HouseholdMember;
  slot: MemberSlot | null;
  entries: Entry[];
}

export function TodaysEntriesTabs({ tabs }: { tabs: TodayTab[] }) {
  return (
    <MemberTabs
      label="รายการวันนี้ของใคร"
      tabs={tabs.map((tab) => ({
        member: tab.member,
        slot: tab.slot,
        badge: (
          <span className="money text-caption">
            <span className="sr-only"> </span>
            {tab.entries.length}
            <span className="sr-only"> รายการ</span>
          </span>
        ),
      }))}
    >
      {(selected) => {
        const current = tabs[selected];
        return current.entries.length === 0 ? (
          <p className="py-2 text-body text-ink-2">วันนี้ยังไม่มีรายการของ{current.member.displayName}</p>
        ) : (
          <ul className="flex flex-col">
            {current.entries.map((entry) => (
              <li key={entry.id} className="border-b border-line last:border-b-0">
                <Link href={`/entries/${entry.id}`} className="flex items-baseline justify-between gap-3 py-3 hover:bg-paper">
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-body">{entry.title}</span>
                    <span className="text-caption text-ink-2">{entryKindLabel(entry)}</span>
                  </span>
                  <span className="money shrink-0 text-figure-sm">{formatBaht(entry.totalSatang)}</span>
                </Link>
              </li>
            ))}
          </ul>
        );
      }}
    </MemberTabs>
  );
}
