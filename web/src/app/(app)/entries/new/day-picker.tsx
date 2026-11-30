'use client';

import { type CalendarDate, dayOfMonth, daysBefore, formatShortThaiDate, weekdayAbbreviation } from '@/lib/format';

const RECENT_DAYS = 7;

export function DayPicker({
  today,
  selected,
  onSelect,
}: {
  today: CalendarDate;
  selected: CalendarDate;
  onSelect: (date: CalendarDate) => void;
}) {
  const recentDays = Array.from({ length: RECENT_DAYS }, (_, daysAgo) => daysBefore(today, daysAgo));

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-label">
        วันที่{' '}
        <span className="font-normal text-ink-2">
          {formatShortThaiDate(selected)}
          {selected === today && ' · วันนี้'}
        </span>
      </legend>
      <div className="grid grid-cols-7 gap-0.75">
        {recentDays.map((day) => (
          <button
            key={day}
            type="button"
            aria-pressed={day === selected}
            aria-label={formatShortThaiDate(day)}
            onClick={() => onSelect(day)}
            className="flex h-15.5 flex-col items-center justify-center border-t-5 border-primary bg-background ring-1 ring-line ring-inset outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink aria-pressed:bg-primary aria-pressed:ring-0"
          >
            <span className="text-caption font-semibold">{weekdayAbbreviation(day)}</span>
            <span className="text-figure-lg tabular-nums">{dayOfMonth(day)}</span>
          </button>
        ))}
      </div>
      <label className="flex items-center justify-between gap-3 text-body text-ink-2">
        วันอื่น
        <input
          type="date"
          max={today}
          value={selected}
          onChange={(event) => event.target.value && onSelect(event.target.value)}
          className="h-11 bg-paper px-3 text-label-lg text-ink outline-none focus-visible:outline-2 focus-visible:outline-ink"
        />
      </label>
    </fieldset>
  );
}
