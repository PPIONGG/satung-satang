import { describe, expect, it } from 'vitest';
import { budgetBarNote, foodDayReadout, lineMessage } from './food-pace';

const BAHT = 100;
const withBudget = { overBudget: false, remainingSatang: 4600 * BAHT, expectedSpentSatang: 1200 * BAHT };

describe('lineMessage', () => {
  it('says how far under the line spending is', () => {
    expect(lineMessage({ ...withBudget, againstExpectedSatang: 200 * BAHT })).toEqual({ over: false, text: 'ต่ำกว่าเส้น ฿200' });
  });

  it('says spending sits on the line when it equals it', () => {
    expect(lineMessage({ ...withBudget, againstExpectedSatang: 0 })).toEqual({ over: false, text: 'ตรงเส้นพอดี' });
  });

  it('says how far past the line spending went', () => {
    expect(lineMessage({ ...withBudget, againstExpectedSatang: -1704 * BAHT })).toEqual({
      over: true,
      text: 'เกินเส้นไป ฿1,704',
    });
  });

  it('says how far over the whole budget spending went once the budget is gone', () => {
    expect(
      lineMessage({ overBudget: true, remainingSatang: -120.5 * BAHT, expectedSpentSatang: 5600 * BAHT, againstExpectedSatang: -900 * BAHT }),
    ).toEqual({ over: true, text: 'เกินงบ ฿120.50' });
  });

  it('is on the line, not over budget, when the whole budget is spent on the last day', () => {
    expect(
      lineMessage({ overBudget: false, remainingSatang: 0, expectedSpentSatang: 5600 * BAHT, againstExpectedSatang: 0 }),
    ).toEqual({ over: false, text: 'ตรงเส้นพอดี' });
  });

  it('has nothing to say without a budget', () => {
    expect(lineMessage({ overBudget: false, remainingSatang: null, expectedSpentSatang: null, againstExpectedSatang: null })).toBeNull();
  });

  it('has nothing to say before the cycle starts, when nothing should be spent yet', () => {
    expect(lineMessage({ overBudget: false, remainingSatang: 5600 * BAHT, expectedSpentSatang: 0, againstExpectedSatang: 0 })).toBeNull();
  });
});

describe('foodDayReadout', () => {
  it('names the day, what was spent so far and on that day', () => {
    expect(foodDayReadout({ date: '2026-11-30', spentSatang: 40 * BAHT, spentSoFarSatang: 1240 * BAHT, expectedSoFarSatang: 800 * BAHT })).toBe(
      'จ. 30 พ.ย. สะสม ฿1,240 · วันนั้น ฿40',
    );
  });

  it('says a day still to come has not arrived', () => {
    expect(foodDayReadout({ date: '2026-12-03', spentSatang: null, spentSoFarSatang: null, expectedSoFarSatang: 1400 * BAHT })).toBe(
      'พฤ. 3 ธ.ค. ยังไม่ถึง',
    );
  });
});

describe('budgetBarNote', () => {
  const noDailyAllowance = { overBudget: false, remainingSatang: 500 * BAHT, expectedSpentSatang: null, againstExpectedSatang: null };

  it('says how far over the budget it is, with or without the daily allowance', () => {
    expect(budgetBarNote({ ...noDailyAllowance, overBudget: true, remainingSatang: -120 * BAHT, overBudgetSatang: 120 * BAHT })).toEqual({
      over: true,
      text: 'เกินงบ ฿120',
    });
    expect(
      budgetBarNote({ ...withBudget, overBudget: true, remainingSatang: -120 * BAHT, againstExpectedSatang: -900 * BAHT, overBudgetSatang: 120 * BAHT }),
    ).toEqual({ over: true, text: 'เกินงบ ฿120' });
  });

  it('speaks about the line while within the budget and the daily allowance is on', () => {
    expect(budgetBarNote({ ...withBudget, againstExpectedSatang: -345 * BAHT, overBudgetSatang: null })).toEqual({
      over: true,
      text: 'เกินเส้นไป ฿345',
    });
  });

  it('has nothing to say within a budget without the daily allowance', () => {
    expect(budgetBarNote({ ...noDailyAllowance, overBudgetSatang: null })).toBeNull();
  });
});
