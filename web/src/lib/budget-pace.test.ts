import { describe, expect, it } from 'vitest';
import { budgetPace } from './budget-pace';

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
