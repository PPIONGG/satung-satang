'use client';

import type { HouseholdMember, SplitMethod } from '@/lib/api';
import { formatBaht } from '@/lib/format';
import { customSharesGap, type SharePreview, type SplitDraft } from './split-preview';

const SPLIT_METHODS: { value: SplitMethod; label: string }[] = [
  { value: 'SOLO', label: 'คนเดียว' },
  { value: 'HALF', label: 'หารครึ่ง' },
  { value: 'CUSTOM', label: 'กำหนดเอง' },
];

const choiceClass =
  'min-h-11.5 bg-background px-3 py-2 text-center text-body ring-1 ring-line ring-inset outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink aria-pressed:bg-primary aria-pressed:ring-0';

export function SplitPicker({
  split,
  amount,
  members,
  recorderId,
  shares,
  onChange,
}: {
  split: SplitDraft;
  amount: string;
  members: HouseholdMember[];
  recorderId: string;
  shares: SharePreview[];
  onChange: (split: SplitDraft) => void;
}) {
  const gap = split.splitMethod === 'CUSTOM' ? customSharesGap(shares, amount) : null;

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-label">วิธีแบ่ง</legend>
      <div className="grid grid-cols-3 gap-1">
        {SPLIT_METHODS.map((method) => (
          <button
            key={method.value}
            type="button"
            aria-pressed={split.splitMethod === method.value}
            onClick={() => onChange({ ...split, splitMethod: method.value })}
            className={choiceClass}
          >
            {method.label}
          </button>
        ))}
      </div>

      {split.splitMethod === 'SOLO' && (
        <div className="grid grid-cols-2 gap-1">
          {members.map((member) => (
            <button
              key={member.id}
              type="button"
              aria-pressed={split.soloMemberId === member.id}
              onClick={() => onChange({ ...split, soloMemberId: member.id })}
              className={choiceClass}
            >
              {member.id === recorderId ? `ของฉัน (${member.displayName})` : `ของ${member.displayName}`}
            </button>
          ))}
        </div>
      )}

      {split.splitMethod === 'CUSTOM' ? (
        <div className="flex flex-col gap-1">
          {members.map((member) => (
            <label key={member.id} className="flex items-center justify-between gap-3 text-body">
              <span className="min-w-0 truncate">{member.displayName}</span>
              <span className="flex w-40 shrink-0 items-baseline gap-1 bg-paper px-3 py-2">
                <span className="text-ink-2">฿</span>
                <input
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0"
                  value={split.customShares[member.id] ?? ''}
                  onChange={(event) =>
                    onChange({ ...split, customShares: { ...split.customShares, [member.id]: event.target.value } })
                  }
                  className="w-full min-w-0 bg-transparent text-right text-figure-sm tabular-nums outline-none placeholder:text-disabled"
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
              <span className="shrink-0 text-figure-sm tabular-nums">
                {share.satang === null ? '฿–' : formatBaht(share.satang)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
