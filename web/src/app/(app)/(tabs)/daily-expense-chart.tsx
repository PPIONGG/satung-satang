'use client';

import { ChartReadout, ColumnChart, useChartSelection } from '@/components/charts/column-chart';
import { LegendLine } from '@/components/charts/legend-line';
import { cappedAxis } from '@/lib/chart-axis';
import {
  clippedBarLabel,
  dailyAxisLabels,
  dailyBarColour,
  type DailyExpense,
  dailyExpenseReadout,
} from '@/lib/daily-expense-bars';
import { type CalendarDate, formatBaht, SATANG_PER_BAHT } from '@/lib/format';

export function DailyExpenseChart({
  days,
  averageSatang,
  today,
}: {
  days: DailyExpense[];
  averageSatang: number | null;
  today: CalendarDate | null;
}) {
  const points = days.map((day) => ({ key: day.date, value: day.expenseSatang }));
  const [selectedIndex, select] = useChartSelection(points, today);
  const axis = cappedAxis(
    points.map((point) => point.value),
    { minimumStep: SATANG_PER_BAHT },
  );
  const axisLabels = dailyAxisLabels(
    days.map((day) => day.date),
    today,
  );

  return (
    <div className="flex flex-col gap-2">
      <ChartReadout>
        {selectedIndex === null ? 'ยังไม่มีวันที่ผ่านไปในรอบนี้' : dailyExpenseReadout(days[selectedIndex])}
      </ChartReadout>
      <div className="pt-5">
        <ColumnChart
          axis={axis}
          columns={days.map((day, index) => ({
            key: day.date,
            spokenLabel: dailyExpenseReadout(day),
            axisLabel: axisLabels[index],
            bars: [{ value: day.expenseSatang, colour: dailyBarColour(day) }],
            clippedLabel: clippedBarLabel(day),
          }))}
          reference={
            averageSatang === null
              ? undefined
              : { value: averageSatang, colour: 'ink-2', labelAboveCeiling: `เฉลี่ย ${formatBaht(averageSatang)}` }
          }
          selectedIndex={selectedIndex}
          onSelect={select}
          tickLabel={formatBaht}
        />
      </div>
      {averageSatang !== null && (
        <LegendLine swatch="dashed">ค่าเฉลี่ยวันละ {formatBaht(averageSatang)}</LegendLine>
      )}
    </div>
  );
}
