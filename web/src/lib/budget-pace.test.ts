import { describe, expect, it } from 'vitest';
import { budgetPace } from './budget-pace';

const BAHT = 100;
const halfwayThroughThirtyDays = { daysPassed: 15, daysInCycle: 30 };

describe('budgetPace', () => {
  it('is within the pace when spending is below where the line says it should be by today', () => {
    const pace = budgetPace({ budgetSatang: 3000 * BAHT, spentSatang: 1000 * BAHT, ...halfwayThroughThirtyDays });

    expect(pace.state).toBe('within');
    expect(pace.fill).toBeCloseTo(1 / 3);
    expect(pace.line).toBe(0.5);
  });

  it('is still within the pace when spending sits exactly on the line', () => {
    const pace = budgetPace({ budgetSatang: 3000 * BAHT, spentSatang: 1500 * BAHT, ...halfwayThroughThirtyDays });

    expect(pace.state).toBe('within');
  });

  it('is ahead of the pace one satang past the line', () => {
    const pace = budgetPace({ budgetSatang: 3000 * BAHT, spentSatang: 1500 * BAHT + 1, ...halfwayThroughThirtyDays });

    expect(pace.state).toBe('ahead');
  });

  it('is over the budget once spending passes the whole budget, and the fill stops at the end', () => {
    const pace = budgetPace({ budgetSatang: 3000 * BAHT, spentSatang: 3500 * BAHT, ...halfwayThroughThirtyDays });

    expect(pace.state).toBe('over');
    expect(pace.fill).toBe(1);
  });

  it('puts the line at the end on the last day of the cycle', () => {
    const pace = budgetPace({ budgetSatang: 3000 * BAHT, spentSatang: 2900 * BAHT, daysPassed: 30, daysInCycle: 30 });

    expect(pace.line).toBe(1);
    expect(pace.state).toBe('within');
  });
});
