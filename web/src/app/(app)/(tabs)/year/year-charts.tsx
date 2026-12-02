'use client';

import { ChartReadout, ColumnChart, useChartSelection } from '@/components/charts/column-chart';
import type { YearSummary } from '@/lib/api';
import { fullRangeAxis } from '@/lib/chart-axis';
import { BASIS_POINTS_PER_PERCENT, formatBaht, formatPercent, SATANG_PER_BAHT } from '@/lib/format';
import { cycleAxisLabels, yearCycleReadout, yearReadoutPoints } from '@/lib/year-charts';


export function YearCharts({ cycles }: { cycles: YearSummary['cycles'] }) {
  const [selectedIndex, select] = useChartSelection(yearReadoutPoints(cycles), null);
  const axisLabels = cycleAxisLabels(cycles.map((row) => row.cycle.namedAfter));
  const columns = cycles.map((row, index) => ({
    key: row.cycle.namedAfter,
    spokenLabel: yearCycleReadout(row),
    axisLabel: axisLabels[index],
  }));
  const columnsWithBars = cycles.map((row, index) => ({
    ...columns[index],
    bars: [
      { value: row.incomeSatang, colour: 'income' as const },
      { value: row.expenseSatang, colour: 'expense' as const },
    ],
  }));
  const savingsRates = cycles.map((row) => row.savingsRateBasisPoints);
  const moneyAxis = fullRangeAxis(
    cycles.flatMap((row) => [row.incomeSatang, row.expenseSatang]),
    { minimumStep: SATANG_PER_BAHT },
  );
  const savingsAxis = fullRangeAxis(savingsRates, { minimumStep: BASIS_POINTS_PER_PERCENT });
  const tickSizerLabels = [
    ...moneyAxis.ticks.map((tick) => formatBaht(tick)),
    ...savingsAxis.ticks.map((tick) => formatPercent(tick)),
  ];

  return (
    <div className="flex flex-col gap-3">
      <ChartReadout>{selectedIndex === null ? 'ปีนี้ยังไม่มีรายการ' : yearCycleReadout(cycles[selectedIndex])}</ChartReadout>

      <figure aria-label="รายรับคู่รายจ่ายของแต่ละรอบบัญชี" className="flex flex-col gap-2">
        <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-2">
          <span className="font-semibold text-ink">รายรับและรายจ่าย</span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-3 rounded-[3px] bg-income" />
            รายรับ (แท่งซ้าย)
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-3 rounded-[3px] bg-expense" />
            รายจ่าย (แท่งขวา)
          </span>
        </figcaption>
        <ColumnChart
          axis={moneyAxis}
          columns={columnsWithBars}
          selectedIndex={selectedIndex}
          onSelect={select}
          tickLabel={formatBaht}
          tickSizerLabels={tickSizerLabels}
        />
      </figure>

      <figure aria-label="อัตราการออมของแต่ละรอบบัญชี" className="flex flex-col gap-2">
        <figcaption className="text-caption font-semibold text-ink">อัตราการออม</figcaption>
        <ColumnChart
          axis={savingsAxis}
          columns={columns}
          lines={[{ values: savingsRates, colour: 'ink' }]}
          selectedIndex={selectedIndex}
          onSelect={select}
          tickLabel={formatPercent}
          height={120}
          tickSizerLabels={tickSizerLabels}
        />
      </figure>
    </div>
  );
}
