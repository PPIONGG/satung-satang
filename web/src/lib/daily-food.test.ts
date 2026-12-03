import { describe, expect, it } from 'vitest';
import type { DailyFood } from './api';
import { dailyFoodList, foodBudgetParts, hasEarlierDailyFood, overFoodBudgetNote, recentDailyFood } from './daily-food';

const BAHT = 100;

function day(date: string, fields: Partial<DailyFood> = {}): DailyFood {
  return {
    date,
    spentSatang: 100 * BAHT,
    remainingDailyAllowanceSatang: 250 * BAHT,
    againstRemainingDailyAllowanceSatang: 150 * BAHT,
    savedSatang: 150 * BAHT,
    refilledSatang: 0,
    ...fields,
  };
}

const NOT_YET = { spentSatang: null, remainingDailyAllowanceSatang: null, againstRemainingDailyAllowanceSatang: null, savedSatang: null, refilledSatang: null };

const SAVED = { savedSatang: 150 * BAHT, savedDeductedSatang: 0 };

function rowsOf(dailyFood: DailyFood[], today: string | null) {
  return dailyFoodList({ dailyFood, ...SAVED }, today)?.rows ?? [];
}

function rowOf(fields: Partial<DailyFood>) {
  return rowsOf([day('2026-11-30', fields)], '2026-12-03')[0];
}

describe('dailyFoodList', () => {
  it('says what a day that stayed under its allowance could spend, ate, and saved', () => {
    expect(rowOf({})).toEqual({
      date: '2026-11-30',
      day: 'จ. 30 พ.ย.',
      remainingDailyAllowance: 'ใช้ได้ ฿250',
      spent: 'กิน ฿100',
      outcome: { over: false, text: 'ประหยัด ฿150' },
      note: null,
    });
  });

  it('says a day that ate exactly its allowance was just right', () => {
    const row = rowOf({ spentSatang: 250 * BAHT, againstRemainingDailyAllowanceSatang: 0, savedSatang: 0 });

    expect(row.outcome).toEqual({ over: false, text: 'พอดี' });
    expect(row.note).toBeNull();
  });

  it('still says just right for a day that ate exactly a lowered allowance, though the plan counts it as giving back', () => {
    const row = rowOf({
      spentSatang: 248.15 * BAHT,
      remainingDailyAllowanceSatang: 248.15 * BAHT,
      againstRemainingDailyAllowanceSatang: 0,
      savedSatang: 0,
      refilledSatang: 1.85 * BAHT,
    });

    expect(row.outcome).toEqual({ over: false, text: 'พอดี' });
    expect(row.note).toBeNull();
  });

  it('says how far over its allowance a day went, in the over colour, and that it is spread over the days left', () => {
    const row = rowOf({ spentSatang: 300.5 * BAHT, againstRemainingDailyAllowanceSatang: -50.5 * BAHT, savedSatang: 0 });

    expect(row.spent).toBe('กิน ฿300.50');
    expect(row.outcome).toEqual({ over: true, text: 'เกิน ฿50.50' });
    expect(row.note).toBe('หารไปวันที่เหลือ');
  });

  it('says no food was recorded on a day without any, and counts the whole day as saved', () => {
    const row = rowOf({ spentSatang: 0, againstRemainingDailyAllowanceSatang: 250 * BAHT, savedSatang: 250 * BAHT });

    expect(row.spent).toBe('ไม่ได้จดค่ากิน');
    expect(row.outcome).toEqual({ over: false, text: 'ประหยัด ฿250' });
  });

  it('says the rest went back to a day that had gone over, when a day saved less than it stayed under', () => {
    const row = rowOf({
      remainingDailyAllowanceSatang: 248.15 * BAHT,
      againstRemainingDailyAllowanceSatang: 148.15 * BAHT,
      savedSatang: 100 * BAHT,
      refilledSatang: 50 * BAHT,
    });

    expect(row.remainingDailyAllowance).toBe('ใช้ได้ ฿248.15');
    expect(row.outcome).toEqual({ over: false, text: 'ประหยัด ฿100' });
    expect(row.note).toBe('ส่วนที่เหลือเติมคืนวันที่กินเกิน');
  });

  it('says how far under its allowance a day stayed, and that it all went back to a day that had gone over, when nothing was left to save', () => {
    const row = rowOf({ spentSatang: 240 * BAHT, againstRemainingDailyAllowanceSatang: 8.15 * BAHT, savedSatang: 0, refilledSatang: 10 * BAHT });

    expect(row.outcome).toEqual({ over: false, text: 'กินน้อยกว่า ฿8.15' });
    expect(row.note).toBe('เติมคืนวันที่กินเกิน');
  });

  it('puts today first, with what it can spend and has eaten, and says it is not counted until the day is over', () => {
    const rows = rowsOf(
      [
        day('2026-12-01'),
        day('2026-12-02', { spentSatang: 0, againstRemainingDailyAllowanceSatang: 250 * BAHT, savedSatang: 250 * BAHT }),
        day('2026-12-03', { spentSatang: 90 * BAHT, againstRemainingDailyAllowanceSatang: 160 * BAHT, savedSatang: null, refilledSatang: null }),
        { date: '2026-12-04', ...NOT_YET },
      ],
      '2026-12-03',
    );

    expect(rows.map((row) => row.date)).toEqual(['2026-12-03', '2026-12-02', '2026-12-01']);
    expect(rows[0]).toEqual({
      date: '2026-12-03',
      day: 'วันนี้ พฤ. 3 ธ.ค.',
      remainingDailyAllowance: 'ใช้ได้ ฿250',
      spent: 'กินแล้ว ฿90',
      outcome: null,
      note: 'ยังไม่นับ จนกว่าจะจบวัน',
    });
  });

  it('starts from the last day of a cycle that has ended, with no row for today', () => {
    const rows = rowsOf([day('2026-11-25'), day('2026-11-26')], null);

    expect(rows.map((row) => row.day)).toEqual(['พฤ. 26 พ.ย.', 'พ. 25 พ.ย.']);
    expect(rows[0].outcome).toEqual({ over: false, text: 'ประหยัด ฿150' });
  });

  it('has no list for a cycle that has not started, though nothing saved is still a figure', () => {
    expect(dailyFoodList({ dailyFood: [{ date: '2026-12-25', ...NOT_YET }], savedSatang: 0, savedDeductedSatang: 0 }, null)).toBeNull();
  });

  it('has no list for a member without a budget, whatever was eaten', () => {
    const dailyFood = [{ date: '2026-11-30', ...NOT_YET, spentSatang: 80 * BAHT }];

    expect(dailyFoodList({ dailyFood, savedSatang: null, savedDeductedSatang: null }, '2026-12-03')).toBeNull();
  });

  it('totals what was saved in the whole cycle under the rows', () => {
    const list = dailyFoodList({ dailyFood: [day('2026-11-30')], savedSatang: 563.75 * BAHT, savedDeductedSatang: 0 }, '2026-12-03');

    expect(list?.summary).toEqual({ deducted: null, total: 'รวมประหยัดได้ ฿563.75' });
  });

  it('says what was taken off when the cycle ate too much of the budget to keep it all', () => {
    const list = dailyFoodList({ dailyFood: [day('2026-11-30')], savedSatang: 50 * BAHT, savedDeductedSatang: 2950 * BAHT }, null);

    expect(list?.summary).toEqual({ deducted: 'หักออก ฿2,950 เพราะกินจนงบเหลือไม่พอ', total: 'รวมประหยัดได้ ฿50' });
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
  const withinBudget = {
    budgetSatang: 7000 * BAHT,
    overBudget: false,
    spentSatang: 1845 * BAHT,
    savedSatang: 563.75 * BAHT,
    spendableSatang: 4591.25 * BAHT,
    remainingSatang: 5155 * BAHT,
  };

  it('splits the budget into spent, saved and still spendable, each with its amount', () => {
    expect(foodBudgetParts(withinBudget)).toEqual([
      { key: 'spent', label: 'ใช้ไป', amountSatang: 1845 * BAHT, amountText: '฿1,845' },
      { key: 'saved', label: 'ประหยัดได้', amountSatang: 563.75 * BAHT, amountText: '฿563.75' },
      { key: 'spendable', label: 'ยังใช้ได้', amountSatang: 4591.25 * BAHT, amountText: '฿4,591.25' },
    ]);
  });

  it('has no parts once the budget is overspent, or without a budget', () => {
    expect(foodBudgetParts({ ...withinBudget, overBudget: true, spendableSatang: -10 * BAHT })).toBeNull();
    expect(
      foodBudgetParts({ budgetSatang: null, overBudget: false, spentSatang: 80 * BAHT, savedSatang: null, spendableSatang: null, remainingSatang: null }),
    ).toBeNull();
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
