import type { YearSummary } from './api';
import { formatBaht, formatCycleMonthShort, formatCycleName, formatPercent } from './format';

type YearCycleFigures = Pick<
  YearSummary['cycles'][number],
  'incomeSatang' | 'expenseSatang' | 'savingsRateBasisPoints'
> & { cycle: Pick<YearSummary['cycles'][number]['cycle'], 'namedAfter'> };

export function yearCycleReadout(row: YearCycleFigures): string {
  const savings =
    row.savingsRateBasisPoints === null
      ? 'ไม่มีอัตราการออม เพราะไม่มีรายรับ'
      : `ออม ${formatPercent(row.savingsRateBasisPoints)}`;
  return [
    formatCycleName(row.cycle.namedAfter),
    `รายรับ ${formatBaht(row.incomeSatang)}`,
    `รายจ่าย ${formatBaht(row.expenseSatang)}`,
    savings,
  ].join(' · ');
}

const LABEL_EVERY_CYCLES = 3;

export function cycleAxisLabels(namedAfters: readonly string[]): string[] {
  return namedAfters.map((namedAfter, index) =>
    index % LABEL_EVERY_CYCLES === 0 ? formatCycleMonthShort(namedAfter) : '',
  );
}

export function yearReadoutPoints(rows: readonly (YearCycleFigures & { cycle: { namedAfter: string } })[]) {
  return rows.map((row) => ({
    key: row.cycle.namedAfter,
    value: row.incomeSatang > 0 || row.expenseSatang > 0 ? 1 : 0,
  }));
}
