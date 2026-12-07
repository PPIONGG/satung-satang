import { describe, expect, it } from 'vitest';
import type { DailyFood } from './api';
import {
  dailyFoodRows,
  dailyListToggleLabel,
  foodBudgetParts,
  foodDayAxis,
  foodDayBarColour,
  foodDayReadout,
  overFoodBudgetNote,
  savedNote,
} from './daily-food';

const BAHT = 100;

function day(date: string, fields: Partial<DailyFood> = {}): DailyFood {
  return { date, spentSatang: 100 * BAHT, againstDailyAllowanceSatang: 150 * BAHT, ...fields };
}

const NOT_YET = { spentSatang: null, againstDailyAllowanceSatang: null };

function rowsOf(dailyFood: DailyFood[], today: string | null) {
  return dailyFoodRows({ dailyFood, savedSatang: 150 * BAHT }, today);
}

function rowOf(fields: Partial<DailyFood>) {
  return rowsOf([day('2026-11-30', fields)], '2026-12-03')[0];
}

describe('dailyFoodRows', () => {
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

  it('has no rows for a cycle that has not started, though nothing saved is still a figure', () => {
    expect(dailyFoodRows({ dailyFood: [{ date: '2026-12-25', ...NOT_YET }], savedSatang: 0 }, null)).toEqual([]);
  });

  it('has no rows for a member without a budget, whatever was eaten, today too', () => {
    const dailyFood = [
      { date: '2026-11-30', ...NOT_YET, spentSatang: 80 * BAHT },
      { date: '2026-12-03', ...NOT_YET, spentSatang: 40 * BAHT },
    ];

    expect(dailyFoodRows({ dailyFood, savedSatang: null }, '2026-12-03')).toEqual([]);
  });
});

describe('dailyListToggleLabel', () => {
  it('offers the daily list with how many days it holds, and offers to hide it once open', () => {
    expect(dailyListToggleLabel(false, 12)).toBe('ดูรายวัน (12 วัน)');
    expect(dailyListToggleLabel(true, 12)).toBe('ซ่อนรายวัน');
  });
});

const TODAY = '2026-12-03';
const WITHIN_TODAY = { today: TODAY, dailyAllowanceSatang: 250 * BAHT, todayAgainstDailyAllowanceSatang: 160 * BAHT };

describe('foodDayReadout', () => {
  it('says what a day that ended ate and how it did against the daily allowance', () => {
    expect(foodDayReadout(day('2026-11-30'), WITHIN_TODAY)).toBe('จ. 30 พ.ย. กิน ฿100 · ประหยัด ฿150');
    expect(foodDayReadout(day('2026-11-30', { spentSatang: 250 * BAHT, againstDailyAllowanceSatang: 0 }), WITHIN_TODAY)).toBe(
      'จ. 30 พ.ย. กิน ฿250 · พอดี',
    );
  });

  it('says เกิน for a day that went over the daily allowance', () => {
    expect(foodDayReadout(day('2026-11-30', { spentSatang: 300 * BAHT, againstDailyAllowanceSatang: -50 * BAHT }), WITHIN_TODAY)).toBe(
      'จ. 30 พ.ย. กิน ฿300 · เกิน ฿50',
    );
  });

  it('says no food was recorded on a day that ended without any', () => {
    expect(foodDayReadout(day('2026-11-30', { spentSatang: 0, againstDailyAllowanceSatang: 250 * BAHT }), WITHIN_TODAY)).toBe(
      'จ. 30 พ.ย. ไม่ได้จดค่ากิน · ประหยัด ฿250',
    );
  });

  it('sets what today has eaten against the daily allowance, without a result while the day runs', () => {
    expect(foodDayReadout(day(TODAY, { spentSatang: 90 * BAHT, againstDailyAllowanceSatang: null }), WITHIN_TODAY)).toBe(
      'วันนี้ พฤ. 3 ธ.ค. กินแล้ว ฿90 จากงบต่อวัน ฿250',
    );
    expect(foodDayReadout(day(TODAY, { spentSatang: 0, againstDailyAllowanceSatang: null }), { ...WITHIN_TODAY, todayAgainstDailyAllowanceSatang: 250 * BAHT })).toBe(
      'วันนี้ พฤ. 3 ธ.ค. กินแล้ว ฿0 จากงบต่อวัน ฿250',
    );
  });

  it('says เกิน once today has eaten past the daily allowance, and not when it ate exactly that', () => {
    const today = day(TODAY, { spentSatang: 300 * BAHT, againstDailyAllowanceSatang: null });

    expect(foodDayReadout(today, { ...WITHIN_TODAY, todayAgainstDailyAllowanceSatang: -50 * BAHT })).toBe(
      'วันนี้ พฤ. 3 ธ.ค. กินแล้ว ฿300 จากงบต่อวัน ฿250 · เกิน ฿50',
    );
    expect(foodDayReadout({ ...today, spentSatang: 250 * BAHT }, { ...WITHIN_TODAY, todayAgainstDailyAllowanceSatang: 0 })).toBe(
      'วันนี้ พฤ. 3 ธ.ค. กินแล้ว ฿250 จากงบต่อวัน ฿250',
    );
  });

  it('says only what a past day ate when it has no result', () => {
    expect(foodDayReadout(day('2026-11-30', { againstDailyAllowanceSatang: null }), WITHIN_TODAY)).toBe('จ. 30 พ.ย. กิน ฿100');
  });

  it('says a day has not come yet', () => {
    expect(foodDayReadout({ date: '2026-12-04', ...NOT_YET }, WITHIN_TODAY)).toBe('ศ. 4 ธ.ค. ยังไม่ถึง');
  });
});

describe('foodDayBarColour', () => {
  it('keeps the member colour for a day within the daily allowance, or exactly on it', () => {
    expect(foodDayBarColour(day('2026-11-30'), WITHIN_TODAY, 'member-1')).toBe('member-1');
    expect(foodDayBarColour(day('2026-11-30', { againstDailyAllowanceSatang: 0 }), WITHIN_TODAY, 'member-1')).toBe('member-1');
  });

  it('turns to the over colour for a day that ended over the daily allowance', () => {
    expect(foodDayBarColour(day('2026-11-30', { againstDailyAllowanceSatang: -1 }), WITHIN_TODAY, 'member-1')).toBe('over');
  });

  it('goes by what today has left, since today has no result of its own yet', () => {
    const today = day(TODAY, { againstDailyAllowanceSatang: null });

    expect(foodDayBarColour(today, WITHIN_TODAY, 'member-1')).toBe('member-1');
    expect(foodDayBarColour(today, { ...WITHIN_TODAY, todayAgainstDailyAllowanceSatang: 0 }, 'member-1')).toBe('member-1');
    expect(foodDayBarColour(today, { ...WITHIN_TODAY, todayAgainstDailyAllowanceSatang: -1 }, 'member-1')).toBe('over');
  });
});

describe('foodDayAxis', () => {
  it('reaches the daily allowance line even when every day ate far less', () => {
    const axis = foodDayAxis([day('2026-11-30', { spentSatang: 20 * BAHT }), { date: '2026-12-01', ...NOT_YET }], 250 * BAHT);

    expect(axis.floor).toBe(0);
    expect(axis.ceiling).toBeGreaterThanOrEqual(250 * BAHT);
  });

  it('still has a scale before any food is recorded', () => {
    const axis = foodDayAxis([day('2026-11-30', { spentSatang: 0 })], 250 * BAHT);

    expect(axis.ceiling).toBeGreaterThanOrEqual(250 * BAHT);
  });

  it('is flat when there is neither food nor a daily allowance', () => {
    expect(foodDayAxis([day('2026-11-30', { spentSatang: 0 })], 0).ceiling).toBe(0);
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
