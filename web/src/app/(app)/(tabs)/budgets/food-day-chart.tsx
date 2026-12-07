'use client';

import type { ChartColour } from '@/components/charts/chart-colour';
import { ChartReadout, ColumnChart, useChartSelection } from '@/components/charts/column-chart';
import { LegendLine } from '@/components/charts/legend-line';
import type { DailyFood } from '@/lib/api';
import { clippedBarLabel, dailyAxisLabels } from '@/lib/daily-expense-bars';
import { type FoodDayContext, foodDayAxis, foodDayBarColour, foodDayReadout } from '@/lib/daily-food';
import { formatBaht } from '@/lib/format';

export function FoodDayChart({
  days,
  context,
  colour,
  barsRise,
}: {
  days: readonly DailyFood[];
  context: FoodDayContext;
  colour: ChartColour;
  barsRise: boolean;
}) {
  const points = days.map((day) => ({ key: day.date, value: day.spentSatang }));
  const [selectedIndex, select] = useChartSelection(points, context.today);
  const axisLabels = dailyAxisLabels(
    days.map((day) => day.date),
    context.today,
  );
  const dailyAllowance = formatBaht(context.dailyAllowanceSatang);

  return (
    <figure aria-label="ค่ากินแต่ละวันเทียบกับงบต่อวัน" className="flex flex-col gap-2">
      <ChartReadout>{selectedIndex === null ? 'ยังไม่มีวันที่ผ่านไปในรอบนี้' : foodDayReadout(days[selectedIndex], context)}</ChartReadout>
      <div className="pt-5">
        <ColumnChart
          axis={foodDayAxis(days, context.dailyAllowanceSatang)}
          columns={days.map((day, index) => ({
            key: day.date,
            spokenLabel: foodDayReadout(day, context),
            axisLabel: axisLabels[index],
            bars: [{ value: day.spentSatang, colour: foodDayBarColour(day, context, colour) }],
            clippedLabel: clippedBarLabel({ date: day.date, expenseSatang: day.spentSatang, overAverageSatang: null }),
          }))}
          reference={{ value: context.dailyAllowanceSatang, colour: 'ink-2', labelAboveCeiling: `งบต่อวัน ${dailyAllowance}` }}
          selectedIndex={selectedIndex}
          onSelect={select}
          tickLabel={formatBaht}
          barsRise={barsRise}
        />
      </div>
      <LegendLine>งบต่อวัน {dailyAllowance}</LegendLine>
    </figure>
  );
}
