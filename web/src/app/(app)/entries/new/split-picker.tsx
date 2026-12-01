'use client';

import type { HouseholdMember, SplitMethod } from '@/lib/api';
import { chipClass, fieldBoxClass, fieldBoxInputClass } from '@/components/page-parts';
import { formatBaht } from '@/lib/format';
import { customSharesGap, type SharePreview, type SplitDraft } from './split-preview';
import { cn } from '@/lib/utils';

const SPLIT_METHODS: { value: SplitMethod; label: string }[] = [
  { value: 'SOLO', label: 'คนเดียว' },
  { value: 'HALF', label: 'หารครึ่ง' },
  { value: 'CUSTOM', label: 'กำหนดเอง' },
];


export function SplitPicker({
  split,
  amount,
  members,
  viewerId,
  shares,
  onChange,
}: {
  split: SplitDraft;
  amount: string;
  members: HouseholdMember[];
  viewerId: string;
  shares: SharePreview[];
  onChange: (split: SplitDraft) => void;
}) {
  const gap = split.splitMethod === 'CUSTOM' ? customSharesGap(shares, amount) : null;

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-label">วิธีแบ่ง</legend>
      <div className="grid grid-cols-3 gap-2">
        {SPLIT_METHODS.map((method) => (
          <button
            key={method.value}
            type="button"
            aria-pressed={split.splitMethod === method.value}
            onClick={() => onChange({ ...split, splitMethod: method.value })}
            className={chipClass}
          >
            {method.label}
          </button>
        ))}
      </div>

      {split.splitMethod === 'SOLO' && (
        <div className="grid grid-cols-2 gap-2">
          {members.map((member) => (
            <button
              key={member.id}
              type="button"
              aria-pressed={split.soloMemberId === member.id}
              onClick={() => onChange({ ...split, soloMemberId: member.id })}
              className={chipClass}
            >
              {member.id === viewerId ? `ของฉัน (${member.displayName})` : `ของ${member.displayName}`}
            </button>
          ))}
        </div>
      )}

      {split.splitMethod === 'CUSTOM' ? (
        <div className="flex flex-col gap-2">
          {members.map((member) => (
            <label key={member.id} className="flex items-center justify-between gap-3 text-body">
              <span className="min-w-0 truncate">{member.displayName}</span>
              <span className={cn(fieldBoxClass, 'w-40 shrink-0')}>
                <span className="text-ink-2">฿</span>
                <input
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0"
                  value={split.customShares[member.id] ?? ''}
                  onChange={(event) =>
                    onChange({ ...split, customShares: { ...split.customShares, [member.id]: event.target.value } })
                  }
                  className={cn(fieldBoxInputClass, 'money text-right text-figure-sm')}
                />
              </span>
            </label>
          ))}
          {gap !== null && gap !== 0 && (
            <p className="text-caption text-over">
              {gap > 0 ? `ยังเหลืออีก ${formatBaht(gap)}` : `เกินยอดเต็ม ${formatBaht(-gap)}`}
            </p>
          )}
        </div>
      ) : (
        <ul aria-label="ส่วนแบ่งของแต่ละคน" className="flex flex-col border-t border-line">
          {shares.map((share) => (
            <li key={share.member.id} className="flex items-baseline justify-between gap-3 border-b border-line py-2 text-body">
              <span className="min-w-0 truncate">{share.member.displayName}</span>
              <span className="money shrink-0 text-figure-sm">
                {share.satang === null ? '฿–' : formatBaht(share.satang)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
