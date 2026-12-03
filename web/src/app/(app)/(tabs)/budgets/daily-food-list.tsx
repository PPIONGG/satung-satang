'use client';

import { useState } from 'react';
import { secondaryButtonClass } from '@/components/page-parts';
import { type DailyFoodList as DailyFoodListContent, hasEarlierDailyFood, recentDailyFood } from '@/lib/daily-food';
import { cn } from '@/lib/utils';

export function DailyFoodList({ list: { rows, summary }, memberName }: { list: DailyFoodListContent; memberName: string }) {
  const [wholeCycle, setWholeCycle] = useState(false);

  return (
    <section aria-label={`ค่ากินรายวันของ${memberName}`} className="flex flex-col gap-2">
      <h4 className="text-label">ค่ากินรายวัน</h4>
      <ol className="flex flex-col divide-y divide-line">
        {recentDailyFood(rows, wholeCycle).map((row) => (
          <li key={row.date} className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-0.5 py-2">
            <span className="text-body">{row.day}</span>
            <span className="money col-span-2 row-start-2 text-caption text-ink-2">
              {row.remainingDailyAllowance} · {row.spent}
            </span>
            {row.outcome && (
              <span className={cn('money col-start-2 row-start-1 text-label', row.outcome.over ? 'font-semibold text-over' : 'text-ink')}>
                {row.outcome.text}
              </span>
            )}
            {row.note && <span className="money col-span-2 text-caption text-ink-2">{row.note}</span>}
          </li>
        ))}
      </ol>
      {hasEarlierDailyFood(rows) && (
        <button type="button" aria-expanded={wholeCycle} onClick={() => setWholeCycle(!wholeCycle)} className={cn(secondaryButtonClass, 'self-start')}>
          {wholeCycle ? 'ดูแค่ 7 วันล่าสุด' : 'ดูทุกวันในรอบ'}
        </button>
      )}
      {summary.deducted && <p className="money text-caption text-ink-2">{summary.deducted}</p>}
      <p className="money text-body font-semibold">{summary.total}</p>
    </section>
  );
}
