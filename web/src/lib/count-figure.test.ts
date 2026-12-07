import { describe, expect, it } from 'vitest';
import { countedAmount, countStart } from './count-figure';

const BAHT = 100;
const FIRST_OPEN = { previous: null, kind: 'left', amount: 90 * BAHT, firstFrom: 250 * BAHT, reducedMotion: false };

describe('countStart', () => {
  it('counts from the daily allowance the first time the figure shows', () => {
    expect(countStart(FIRST_OPEN)).toBe(250 * BAHT);
  });

  it('counts from the figure shown before once it has changed', () => {
    expect(countStart({ ...FIRST_OPEN, previous: { kind: 'left', amount: 160 * BAHT } })).toBe(160 * BAHT);
  });

  it('counts up from zero when the figure turns from what is left into how far over', () => {
    expect(countStart({ ...FIRST_OPEN, kind: 'over', amount: 40 * BAHT, previous: { kind: 'left', amount: 160 * BAHT } })).toBe(0);
  });

  it('does not count when the figure is the one already shown', () => {
    expect(countStart({ ...FIRST_OPEN, previous: { kind: 'left', amount: 90 * BAHT } })).toBeNull();
  });

  it('does not count when the first figure is already where it would start, such as a day with nothing eaten', () => {
    expect(countStart({ ...FIRST_OPEN, amount: 250 * BAHT })).toBeNull();
  });

  it('counts all the way down to zero when today ate the daily allowance exactly', () => {
    expect(countStart({ ...FIRST_OPEN, amount: 0 })).toBe(250 * BAHT);
    expect(countStart({ ...FIRST_OPEN, amount: 0, previous: { kind: 'left', amount: 0 } })).toBeNull();
  });

  it('does not count a figure that shows after the page has finished entering', () => {
    expect(countStart({ ...FIRST_OPEN, firstFrom: null })).toBeNull();
  });

  it('never counts for someone who asked for reduced motion', () => {
    expect(countStart({ ...FIRST_OPEN, reducedMotion: true })).toBeNull();
    expect(countStart({ ...FIRST_OPEN, reducedMotion: true, previous: { kind: 'left', amount: 160 * BAHT } })).toBeNull();
  });
});

describe('countedAmount', () => {
  it('starts on the figure it counts from and ends exactly on the real one, satang included', () => {
    expect(countedAmount(250 * BAHT, 90.5 * BAHT, 0)).toBe(250 * BAHT);
    expect(countedAmount(250 * BAHT, 90.5 * BAHT, 1)).toBe(90.5 * BAHT);
    expect(countedAmount(250 * BAHT, 90.5 * BAHT, 1.2)).toBe(90.5 * BAHT);
  });

  it('shows whole baht on the way, most of the distance already covered by half time', () => {
    expect(countedAmount(250 * BAHT, 90 * BAHT, 0.5)).toBe(100 * BAHT);
    expect(countedAmount(0, 40.25 * BAHT, 0.5)).toBe(38 * BAHT);
  });
});
