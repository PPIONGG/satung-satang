'use client';

import type { ChartColour } from '@/components/charts/chart-colour';
import { ChartReadout, ColumnChart, useChartSelection } from '@/components/charts/column-chart';
import { LegendLine } from '@/components/charts/legend-line';
import type { DailyFood } from '@/lib/api';
import { fullRangeAxis } from '@/lib/chart-axis';
import { dailyAxisLabels } from '@/lib/daily-expense-bars';
import { foodDayReadout } from '@/lib/food-pace';
import { type CalendarDate, formatBaht, SATANG_PER_BAHT } from '@/lib/format';

export function FoodSoFarChart({
  days,
  today,
  colour,
  memberName,
}: {
  days: DailyFood[];
  today: CalendarDate | null;
  colour: ChartColour;
  memberName: string;
}) {
  const spentSoFar = days.map((day) => day.spentSoFarSatang);
  const expectedSoFar = days.map((day) => day.expectedSoFarSatang);
  const hasLine = expectedSoFar.some((value) => value !== null);
  const points = days.map((day) => ({ key: day.date, value: day.spentSoFarSatang }));
  const [selectedIndex, select] = useChartSelection(points, today);
  const axis = fullRangeAxis([...spentSoFar, ...expectedSoFar], { minimumStep: SATANG_PER_BAHT });
  const axisLabels = dailyAxisLabels(
    days.map((day) => day.date),
    today,
  );

  return (
    <figure aria-label={`ค่ากินสะสมของ${memberName}`} className="flex flex-col gap-2">
      <ChartReadout>
        {selectedIndex === null ? 'ยังไม่มีวันที่ผ่านไปในรอบนี้' : foodDayReadout(days[selectedIndex])}
      </ChartReadout>
      <ColumnChart
        axis={axis}
        columns={days.map((day, index) => ({
          key: day.date,
          spokenLabel: foodDayReadout(day),
          axisLabel: axisLabels[index],
        }))}
        lines={[
          ...(hasLine ? [{ values: expectedSoFar, colour: 'ink-2' as const, dashed: true, dotOnlySelected: true }] : []),
          { values: spentSoFar, colour },
        ]}
        selectedIndex={selectedIndex}
        onSelect={select}
        tickLabel={formatBaht}
        height={140}
      />
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1">
        <LegendLine swatch={{ line: colour }}>ค่ากินสะสม</LegendLine>
        {hasLine && <LegendLine swatch="dashed">เส้นที่ควรใช้ (งบต่อวัน × วันที่ผ่านไป)</LegendLine>}
      </figcaption>
    </figure>
  );
}
