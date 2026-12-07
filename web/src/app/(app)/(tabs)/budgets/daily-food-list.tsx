'use client';

import { useId, useState } from 'react';
import { secondaryButtonClass } from '@/components/page-parts';
import { staggerStep } from '@/components/stagger-step';
import { type DailyFoodRow, dailyListToggleLabel } from '@/lib/daily-food';
import { cn } from '@/lib/utils';


export function DailyFoodList({ rows }: { rows: readonly DailyFoodRow[] }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (rows.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      <button type="button" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)} className={cn(secondaryButtonClass, 'self-start')}>
        {dailyListToggleLabel(open, rows.length)}
      </button>
      {open && (
        <ol id={listId} className="flex flex-col divide-y divide-line">
          {rows.map((row, index) => (
            <li key={row.date} className="food-row grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-0.5 py-2" style={staggerStep(index)}>
              <span className="text-body">{row.day}</span>
              <span className="money col-span-2 row-start-2 text-caption text-ink-2">{row.spent}</span>
              {row.outcome && (
                <span className={cn('money col-start-2 row-start-1 text-label', row.outcome.over ? 'font-semibold text-over' : 'text-ink')}>
                  {row.outcome.text}
                </span>
              )}
              {row.note && <span className="money col-span-2 text-caption text-ink-2">{row.note}</span>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
