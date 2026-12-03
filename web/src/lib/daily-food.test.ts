import { describe, expect, it } from 'vitest';
import type { DailyFood } from './api';
import { dailyFoodList, foodBudgetParts, hasEarlierDailyFood, overFoodBudgetNote, recentDailyFood, savedNote } from './daily-food';

const BAHT = 100;

function day(date: string, fields: Partial<DailyFood> = {}): DailyFood {
  return { date, spentSatang: 100 * BAHT, againstDailyAllowanceSatang: 150 * BAHT, ...fields };
}

const NOT_YET = { spentSatang: null, againstDailyAllowanceSatang: null };

function rowsOf(dailyFood: DailyFood[], today: string | null) {
  return dailyFoodList({ dailyFood, savedSatang: 150 * BAHT }, today)?.rows ?? [];
}

function rowOf(fields: Partial<DailyFood>) {
  return rowsOf([day('2026-11-30', fields)], '2026-12-03')[0];
}

describe('dailyFoodList', () => {
  it('says what a day that stayed under the daily allowance ate and saved', () => {
    expect(rowOf({})).toEqual({
      date: '2026-11-30',
      day: 'จ. 30 พ.ย.',
      spent: 'กิน ฿100',
      outcome: { over: false, text: 'ประหยัด ฿150' },
      note: null,
    });
  });

  it('says a day that ate exactly the daily allowance was just right', () => {
    expect(rowOf({ spentSatang: 250 * BAHT, againstDailyAllowanceSatang: 0 }).outcome).toEqual({ over: false, text: 'พอดี' });
  });

  it('says how far over the daily allowance a day went, in the over colour', () => {
    const row = rowOf({ spentSatang: 300.5 * BAHT, againstDailyAllowanceSatang: -50.5 * BAHT });

    expect(row.spent).toBe('กิน ฿300.50');
    expect(row.outcome).toEqual({ over: true, text: 'เกิน ฿50.50' });
    expect(row.note).toBeNull();
  });

  it('says no food was recorded on a day without any, and counts the whole day as saved', () => {
    const row = rowOf({ spentSatang: 0, againstDailyAllowanceSatang: 250 * BAHT });

    expect(row.spent).toBe('ไม่ได้จดค่ากิน');
    expect(row.outcome).toEqual({ over: false, text: 'ประหยัด ฿250' });
  });

  it('puts today first, with what it has eaten, and says it is not counted until the day is over', () => {
    const rows = rowsOf(
      [
        day('2026-12-01'),
        day('2026-12-02', { spentSatang: 0, againstDailyAllowanceSatang: 250 * BAHT }),
        day('2026-12-03', { spentSatang: 90 * BAHT, againstDailyAllowanceSatang: null }),
        { date: '2026-12-04', ...NOT_YET },
      ],
      '2026-12-03',
    );

    expect(rows.map((row) => row.date)).toEqual(['2026-12-03', '2026-12-02', '2026-12-01']);
    expect(rows[0]).toEqual({
      date: '2026-12-03',
      day: 'วันนี้ พฤ. 3 ธ.ค.',
      spent: 'กินแล้ว ฿90',
      outcome: null,
      note: 'ยังไม่นับ จนกว่าจะจบวัน',
    });
  });

  it('says today has eaten nothing yet', () => {
    const rows = rowsOf([day('2026-12-03', { spentSatang: 0, againstDailyAllowanceSatang: null })], '2026-12-03');

    expect(rows[0].spent).toBe('กินแล้ว ฿0');
  });

  it('starts from the last day of a cycle that has ended, with no row for today', () => {
    const rows = rowsOf([day('2026-11-25'), day('2026-11-26')], null);

    expect(rows.map((row) => row.day)).toEqual(['พฤ. 26 พ.ย.', 'พ. 25 พ.ย.']);
    expect(rows[0].outcome).toEqual({ over: false, text: 'ประหยัด ฿150' });
  });

  it('has no list for a cycle that has not started, though nothing saved is still a figure', () => {
    expect(dailyFoodList({ dailyFood: [{ date: '2026-12-25', ...NOT_YET }], savedSatang: 0 }, null)).toBeNull();
  });

  it('has no list for a member without a budget, whatever was eaten, today too', () => {
    const dailyFood = [
      { date: '2026-11-30', ...NOT_YET, spentSatang: 80 * BAHT },
      { date: '2026-12-03', ...NOT_YET, spentSatang: 40 * BAHT },
    ];

    expect(dailyFoodList({ dailyFood, savedSatang: null }, '2026-12-03')).toBeNull();
  });

  it('totals what was saved in the whole cycle under the rows', () => {
    const list = dailyFoodList({ dailyFood: [day('2026-11-30')], savedSatang: 563.75 * BAHT }, '2026-12-03');

    expect(list?.total).toEqual({ over: false, text: 'รวมประหยัดได้ ฿563.75' });
  });

  it('totals how much the whole cycle ate too much, in the over colour, once saved is below zero', () => {
    const list = dailyFoodList({ dailyFood: [day('2026-11-30')], savedSatang: -120 * BAHT }, null);

    expect(list?.total).toEqual({ over: true, text: 'รวมกินเกินไป ฿120' });
  });
});

describe('savedNote', () => {
  it('says what was saved', () => {
    expect(savedNote(563.75 * BAHT)).toEqual({ over: false, label: 'ประหยัดได้', amount: '฿563.75' });
  });

  it('says nothing was saved yet when saved is zero', () => {
    expect(savedNote(0)).toEqual({ over: false, label: 'ประหยัดได้', amount: '฿0' });
  });

  it('says how much was eaten too much, in the over colour, when saved is below zero', () => {
    expect(savedNote(-0.01 * BAHT)).toEqual({ over: true, label: 'กินเกินไป', amount: '฿0.01' });
  });
});

describe('recentDailyFood', () => {
  const nineDays = ['27', '28', '29', '30'].map((d) => day(`2026-11-${d}`)).concat(['01', '02', '03', '04', '05'].map((d) => day(`2026-12-${d}`)));
  const rows = rowsOf(nineDays, null);

  it('keeps the seven newest days', () => {
    expect(recentDailyFood(rows, false).map((row) => row.date)).toEqual([
      '2026-12-05',
      '2026-12-04',
      '2026-12-03',
      '2026-12-02',
      '2026-12-01',
      '2026-11-30',
      '2026-11-29',
    ]);
  });

  it('keeps every day once the whole cycle is asked for', () => {
    expect(recentDailyFood(rows, true)).toHaveLength(9);
  });

  it('has earlier days to show only past the seventh day', () => {
    expect(hasEarlierDailyFood(rowsOf(nineDays.slice(0, 7), null))).toBe(false);
    expect(hasEarlierDailyFood(rowsOf(nineDays.slice(0, 8), null))).toBe(true);
  });
});

describe('foodBudgetParts', () => {
  const withinBudget = { overBudget: false, spentSatang: 1845 * BAHT, remainingSatang: 5155 * BAHT };

  it('splits the budget into spent and remaining, each with its amount', () => {
    expect(foodBudgetParts(withinBudget)).toEqual([
      { key: 'spent', label: 'ใช้ไป', amountSatang: 1845 * BAHT, amountText: '฿1,845' },
      { key: 'remaining', label: 'เหลือ', amountSatang: 5155 * BAHT, amountText: '฿5,155' },
    ]);
  });

  it('keeps both parts when nothing was spent yet, or when the budget is spent exactly', () => {
    expect(foodBudgetParts({ ...withinBudget, spentSatang: 0, remainingSatang: 7000 * BAHT })?.map((part) => part.amountText)).toEqual(['฿0', '฿7,000']);
    expect(foodBudgetParts({ ...withinBudget, spentSatang: 7000 * BAHT, remainingSatang: 0 })?.map((part) => part.amountText)).toEqual(['฿7,000', '฿0']);
  });

  it('has no parts once the budget is overspent, or without a budget', () => {
    expect(foodBudgetParts({ ...withinBudget, overBudget: true, remainingSatang: -10 * BAHT })).toBeNull();
    expect(foodBudgetParts({ overBudget: false, spentSatang: 80 * BAHT, remainingSatang: null })).toBeNull();
  });
});

describe('overFoodBudgetNote', () => {
  it('says how far over the budget the cycle is', () => {
    expect(overFoodBudgetNote({ overBudget: true, remainingSatang: -120.5 * BAHT })).toEqual({ over: true, text: 'เกินงบ ฿120.50' });
  });

  it('has nothing to say within the budget, or when the budget is spent exactly', () => {
    expect(overFoodBudgetNote({ overBudget: false, remainingSatang: 0 })).toBeNull();
    expect(overFoodBudgetNote({ overBudget: false, remainingSatang: null })).toBeNull();
  });
});
