import { describe, expect, it } from 'vitest';
import { clippedBarLabel, dailyAxisLabels, dailyBarColour, dailyExpenseReadout, dayExpenseOf } from './daily-expense-bars';

const BAHT = 100;

const days = [
  { date: '2026-11-28', expenseSatang: 300 * BAHT, overAverageSatang: 0 },
  { date: '2026-11-30', expenseSatang: 9500 * BAHT, overAverageSatang: 9200 * BAHT },
  { date: '2026-12-01', expenseSatang: null, overAverageSatang: null },
];

describe('dailyBarColour', () => {
  it('colours a day that went over the average as over, and any other day as ordinary', () => {
    expect(days.map(dailyBarColour)).toEqual(['day-bar', 'day-over', 'day-bar']);
  });
});

describe('clippedBarLabel', () => {
  it('prints the amount of a day that has come, and nothing for a day still to come', () => {
    expect(clippedBarLabel(days[1])).toBe('฿9,500');
    expect(clippedBarLabel(days[2])).toBeUndefined();
  });
});

describe('dailyAxisLabels', () => {
  const cycleDays = ['2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];

  it('labels the first day and every seventh day after it with the day of the month', () => {
    expect(dailyAxisLabels(cycleDays, null)).toEqual(['27', '', '', '', '', '', '', '4']);
  });

  it('labels today as today, and drops day numbers within three days of it so the labels do not overlap', () => {
    expect(dailyAxisLabels(cycleDays, '2026-12-02')).toEqual(['27', '', '', '', '', 'วันนี้', '', '']);
    expect(dailyAxisLabels(cycleDays, '2026-11-29')).toEqual(['', '', 'วันนี้', '', '', '', '', '4']);
  });
});

describe('dailyExpenseReadout', () => {
  it('names the day and its spending, and how far it went over the average', () => {
    expect(dailyExpenseReadout(days[1])).toBe('จ. 30 พ.ย. ใช้ไป ฿9,500 · เกินค่าเฉลี่ย ฿9,200');
  });

  it('says nothing about the average on a day that did not go over it', () => {
    expect(dailyExpenseReadout(days[0])).toBe('ส. 28 พ.ย. ใช้ไป ฿300');
  });

  it('says a day still to come has not arrived', () => {
    expect(dailyExpenseReadout(days[2])).toBe('อ. 1 ธ.ค. ยังไม่ถึง');
  });
});

describe('dayExpenseOf', () => {
  const days = [
    { date: '2026-11-27', expenseSatang: 12000, overAverageSatang: 0 },
    { date: '2026-11-28', expenseSatang: 0, overAverageSatang: 0 },
  ];

  it('finds the expenses of a day in the cycle', () => {
    expect(dayExpenseOf(days, '2026-11-27')).toBe(12000);
  });

  it('is nothing for a day the cycle does not list', () => {
    expect(dayExpenseOf(days, '2026-12-30')).toBe(0);
  });
});
