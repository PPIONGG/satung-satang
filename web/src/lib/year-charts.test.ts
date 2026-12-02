import { describe, expect, it } from 'vitest';
import { cycleAxisLabels, yearCycleReadout, yearReadoutPoints } from './year-charts';

const BAHT = 100;

describe('yearCycleReadout', () => {
  it('reads the income, expenses and savings rate of a cycle', () => {
    expect(
      yearCycleReadout({
        cycle: { namedAfter: '2026-03' },
        incomeSatang: 32000 * BAHT,
        expenseSatang: 24000 * BAHT,
        savingsRateBasisPoints: 2500,
      }),
    ).toBe('รอบเดือนมีนาคม 2569 · รายรับ ฿32,000 · รายจ่าย ฿24,000 · ออม 25%');
  });

  it('says there is no savings rate for a cycle without income', () => {
    expect(
      yearCycleReadout({
        cycle: { namedAfter: '2026-04' },
        incomeSatang: 0,
        expenseSatang: 500 * BAHT,
        savingsRateBasisPoints: null,
      }),
    ).toBe('รอบเดือนเมษายน 2569 · รายรับ ฿0 · รายจ่าย ฿500 · ไม่มีอัตราการออม เพราะไม่มีรายรับ');
  });

  it('writes a negative savings rate with its sign', () => {
    expect(
      yearCycleReadout({
        cycle: { namedAfter: '2026-05' },
        incomeSatang: 10000 * BAHT,
        expenseSatang: 12500 * BAHT,
        savingsRateBasisPoints: -2500,
      }),
    ).toBe('รอบเดือนพฤษภาคม 2569 · รายรับ ฿10,000 · รายจ่าย ฿12,500 · ออม -25%');
  });
});

describe('cycleAxisLabels', () => {
  it('names every third month without the year, so the labels fit under a phone-wide chart', () => {
    const year = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];

    expect(cycleAxisLabels(year)).toEqual(['ม.ค.', '', '', 'เม.ย.', '', '', 'ก.ค.', '', '', 'ต.ค.', '', '']);
  });
});

describe('yearReadoutPoints', () => {
  it('marks a cycle with income only, or expenses only, as having entries, so the readout can start on it', () => {
    const row = (namedAfter: string, incomeSatang: number, expenseSatang: number) => ({
      cycle: { namedAfter },
      incomeSatang,
      expenseSatang,
      savingsRateBasisPoints: null,
    });

    expect(yearReadoutPoints([row('2026-10', 0, 500), row('2026-11', 32000, 0), row('2026-12', 0, 0)])).toEqual([
      { key: '2026-10', value: 1 },
      { key: '2026-11', value: 1 },
      { key: '2026-12', value: 0 },
    ]);
  });
});
