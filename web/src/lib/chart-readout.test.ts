import { describe, expect, it } from 'vitest';
import { initialReadoutIndex } from './chart-readout';

const day = (key: string, value: number | null) => ({ key, value });

describe('initialReadoutIndex', () => {
  it('starts on today when today is in the chart, even before anything is spent today', () => {
    const days = [day('2026-11-27', 120), day('2026-11-28', 0), day('2026-11-29', 0), day('2026-11-30', null)];

    expect(initialReadoutIndex(days, '2026-11-29')).toBe(2);
  });

  it('starts on the latest day with spending when the chart has no today', () => {
    const days = [day('2026-10-27', 100), day('2026-10-28', 0), day('2026-10-29', 300), day('2026-10-30', 0)];

    expect(initialReadoutIndex(days, '2026-12-01')).toBe(2);
  });

  it('starts on the latest known day when nothing was spent', () => {
    const days = [day('2026-10-27', 0), day('2026-10-28', 0), day('2026-10-29', null)];

    expect(initialReadoutIndex(days, '2026-12-01')).toBe(1);
  });

  it('starts on nothing when no point has a value yet', () => {
    const days = [day('2027-01-27', null), day('2027-01-28', null)];

    expect(initialReadoutIndex(days, '2026-12-01')).toBeNull();
  });
});
