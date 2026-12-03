import { describe, expect, it } from 'vitest';
import { budgetPace, budgetBarNote, overWordBesideBar } from './budget-pace';

const BAHT = 100;
const halfwayThroughThreeThousand = { budgetSatang: 3000 * BAHT, expectedSpentSatang: 1500 * BAHT };

describe('budgetPace', () => {
  it('is within the pace when spending is below where the line says it should be by today', () => {
    const pace = budgetPace({ ...halfwayThroughThreeThousand, spentSatang: 1000 * BAHT });

    expect(pace.state).toBe('within');
    expect(pace.fill).toBeCloseTo(1 / 3);
    expect(pace.line).toBe(0.5);
  });

  it('is still within the pace when spending sits exactly on the line', () => {
    const pace = budgetPace({ ...halfwayThroughThreeThousand, spentSatang: 1500 * BAHT });

    expect(pace.state).toBe('within');
  });

  it('is ahead of the pace one satang past the line', () => {
    const pace = budgetPace({ ...halfwayThroughThreeThousand, spentSatang: 1500 * BAHT + 1 });

    expect(pace.state).toBe('ahead');
  });

  it('is over the budget once spending passes the whole budget, and the fill stops at the end', () => {
    const pace = budgetPace({ ...halfwayThroughThreeThousand, spentSatang: 3500 * BAHT });

    expect(pace.state).toBe('over');
    expect(pace.fill).toBe(1);
  });

  it('puts the line at the end on the last day of the cycle, and spending the whole budget is not over it', () => {
    const pace = budgetPace({ budgetSatang: 3000 * BAHT, expectedSpentSatang: 3000 * BAHT, spentSatang: 3000 * BAHT });

    expect(pace.line).toBe(1);
    expect(pace.state).toBe('within');
  });

  it('is over the budget as soon as anything is spent against a budget of zero', () => {
    expect(budgetPace({ budgetSatang: 0, expectedSpentSatang: 0, spentSatang: 1 })).toEqual({ fill: 1, line: 0, state: 'over' });
    expect(budgetPace({ budgetSatang: 0, expectedSpentSatang: 0, spentSatang: 0 })).toEqual({ fill: 0, line: 0, state: 'within' });
  });

  it('has no line and is never ahead of a pace when the budget has no expected spending', () => {
    expect(budgetPace({ budgetSatang: 3000 * BAHT, spentSatang: 2900 * BAHT })).toEqual({ fill: 2900 / 3000, line: null, state: 'within' });
    expect(budgetPace({ budgetSatang: 3000 * BAHT, spentSatang: 3000 * BAHT + 1 })).toMatchObject({ fill: 1, line: null, state: 'over' });
    expect(budgetPace({ budgetSatang: 0, spentSatang: 1 })).toEqual({ fill: 1, line: null, state: 'over' });
  });
});

describe('คำว่าเกินข้างแถบงบ', () => {
  it('says the bar is past the line or over the budget when nothing under it says so', () => {
    expect(overWordBesideBar('ahead', null)).toBe('เกินเส้น');
    expect(overWordBesideBar('over', null)).toBe('เกินงบ');
  });

  it('says it even when the note under the bar is not about being over', () => {
    expect(overWordBesideBar('ahead', { over: false, text: 'ต่ำกว่าเส้น ฿10' })).toBe('เกินเส้น');
  });

  it('leaves it to the note under the bar when that note already says it is over', () => {
    expect(overWordBesideBar('ahead', { over: true, text: 'เกินเส้นไป ฿345' })).toBeNull();
    expect(overWordBesideBar('over', { over: true, text: 'เกินงบ ฿120' })).toBeNull();
  });

  it('says nothing while the spending is within the pace', () => {
    expect(overWordBesideBar('within', null)).toBeNull();
  });
});

describe('budgetBarNote', () => {
  const onTheLine = { overBudgetSatang: null, expectedSpentSatang: 1200 * BAHT, againstExpectedSatang: 0 };

  it('says how far over the budget it is, with or without the daily allowance', () => {
    expect(budgetBarNote({ overBudgetSatang: 120.5 * BAHT, expectedSpentSatang: null, againstExpectedSatang: null })).toEqual({
      over: true,
      text: 'เกินงบ ฿120.50',
    });
    expect(budgetBarNote({ ...onTheLine, overBudgetSatang: 120 * BAHT, againstExpectedSatang: -900 * BAHT })).toEqual({ over: true, text: 'เกินงบ ฿120' });
  });

  it('says how far under the line spending is', () => {
    expect(budgetBarNote({ ...onTheLine, againstExpectedSatang: 200 * BAHT })).toEqual({ over: false, text: 'ต่ำกว่าเส้น ฿200' });
  });

  it('says spending is on the line exactly', () => {
    expect(budgetBarNote(onTheLine)).toEqual({ over: false, text: 'ตรงเส้นพอดี' });
  });

  it('says how far past the line spending is, as being over', () => {
    expect(budgetBarNote({ ...onTheLine, againstExpectedSatang: -1704 * BAHT })).toEqual({ over: true, text: 'เกินเส้นไป ฿1,704' });
  });

  it('has nothing to say within a budget without the daily allowance', () => {
    expect(budgetBarNote({ overBudgetSatang: null, expectedSpentSatang: null, againstExpectedSatang: null })).toBeNull();
  });

  it('has nothing to say before the cycle starts, when nothing is expected to be spent yet', () => {
    expect(budgetBarNote({ overBudgetSatang: null, expectedSpentSatang: 0, againstExpectedSatang: 0 })).toBeNull();
  });
});
