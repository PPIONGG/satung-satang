import { describe, expect, it } from 'vitest';
import { cycleOf, cyclesNamedInYear, nextCycle, previousCycle } from '../src/cycle';

describe('รอบบัญชีจากวันเริ่มรอบ 27', () => {
  it('starts on the 27th when that is a weekday and ends the day before the next start', () => {
    expect(cycleOf('2027-02-10', 27)).toEqual({ start: '2027-01-27', end: '2027-02-25', days: 30, namedAfter: '2027-02' });
  });

  it('starts on the Friday before when the 27th is a Saturday', () => {
    expect(cycleOf('2027-03-01', 27)).toEqual({ start: '2027-02-26', end: '2027-03-25', days: 28, namedAfter: '2027-03' });
  });

  it('starts on the Friday before when the 27th is a Sunday, across the turn of the year', () => {
    expect(cycleOf('2027-01-05', 27)).toEqual({ start: '2026-12-25', end: '2027-01-26', days: 33, namedAfter: '2027-01' });
  });

  it.each([
    ['its first day', '2026-11-27'],
    ['a day in the middle', '2026-12-02'],
    ['its last day', '2026-12-24'],
  ])('puts %s in the December cycle', (_case, date) => {
    expect(cycleOf(date, 27)).toEqual({ start: '2026-11-27', end: '2026-12-24', days: 28, namedAfter: '2026-12' });
  });

  it('puts the day before a cycle starts and the day after it ends in the neighbouring cycles', () => {
    expect(cycleOf('2026-11-26', 27).namedAfter).toBe('2026-11');
    expect(cycleOf('2026-12-25', 27).namedAfter).toBe('2027-01');
  });

  it('steps to the cycle before and the cycle after', () => {
    const december = cycleOf('2026-12-02', 27);

    expect(previousCycle(december, 27)).toEqual({ start: '2026-10-27', end: '2026-11-26', days: 31, namedAfter: '2026-11' });
    expect(nextCycle(december, 27)).toEqual({ start: '2026-12-25', end: '2027-01-26', days: 33, namedAfter: '2027-01' });
  });
});

describe('วันเริ่มรอบที่เดือนนั้นไม่มี', () => {
  it('starts on the last day of a month shorter than the cycle start day', () => {
    expect(cycleOf('2027-05-01', 31)).toEqual({ start: '2027-04-30', end: '2027-05-30', days: 31, namedAfter: '2027-05' });
    expect(cycleOf('2027-04-15', 31)).toEqual({ start: '2027-03-31', end: '2027-04-29', days: 30, namedAfter: '2027-04' });
  });

  it('moves the last day of a short month to the Friday before when it is a Saturday', () => {
    expect(cycleOf('2026-02-27', 30)).toEqual({ start: '2026-02-27', end: '2026-03-29', days: 31, namedAfter: '2026-03' });
    expect(cycleOf('2026-02-26', 30)).toEqual({ start: '2026-01-30', end: '2026-02-26', days: 28, namedAfter: '2026-02' });
  });
});

describe('วันเริ่มรอบวันที่ 1', () => {
  it('starts in the month before when the 1st is a Saturday, and is still named after the month it ends in', () => {
    expect(cycleOf('2026-07-31', 1)).toEqual({ start: '2026-07-31', end: '2026-08-31', days: 32, namedAfter: '2026-08' });
    expect(cycleOf('2026-07-30', 1)).toEqual({ start: '2026-07-01', end: '2026-07-30', days: 30, namedAfter: '2026-07' });
  });
});

describe('ชื่อรอบเมื่อวันเริ่มรอบจริงถูกเลื่อนข้ามเดือน', () => {
  it('names three cycles in a row after three different months when the cycle start day is the 2nd', () => {
    expect(cycleOf('2019-12-20', 2)).toEqual({ start: '2019-12-02', end: '2020-01-01', days: 31, namedAfter: '2020-01' });
    expect(cycleOf('2020-01-15', 2)).toEqual({ start: '2020-01-02', end: '2020-01-30', days: 29, namedAfter: '2020-02' });
    expect(cycleOf('2020-02-10', 2)).toEqual({ start: '2020-01-31', end: '2020-03-01', days: 31, namedAfter: '2020-03' });
  });
});

describe('รอบบัญชีของปีเมื่อวันเริ่มรอบถูกเลื่อนข้ามเดือน', () => {
  it('starts the year with the cycle named after January, whichever cycle holds mid January', () => {
    const cycles = cyclesNamedInYear(2020, 2);

    expect(cycles).toHaveLength(12);
    expect(cycles[0]).toEqual({ start: '2019-12-02', end: '2020-01-01', days: 31, namedAfter: '2020-01' });
    expect(cycles[1]).toEqual({ start: '2020-01-02', end: '2020-01-30', days: 29, namedAfter: '2020-02' });
    expect(cycles[11].namedAfter).toBe('2020-12');
  });
});
