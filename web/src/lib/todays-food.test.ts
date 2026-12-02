import { describe, expect, it } from 'vitest';
import { todayAgainstAllowance } from './todays-food';

const BAHT = 100;

describe('todayAgainstAllowance', () => {
  it('says how far today went over the daily allowance', () => {
    expect(todayAgainstAllowance(-45 * BAHT)).toEqual({ over: true, text: 'เกินงบต่อวัน ฿45' });
  });

  it('says what is left of the daily allowance, including when today used exactly all of it', () => {
    expect(todayAgainstAllowance(30 * BAHT)).toEqual({ over: false, text: 'อยู่ในงบต่อวัน เหลือ ฿30' });
    expect(todayAgainstAllowance(0)).toEqual({ over: false, text: 'อยู่ในงบต่อวัน เหลือ ฿0' });
  });

  it('has nothing to say without a budget or outside today', () => {
    expect(todayAgainstAllowance(null)).toBeNull();
  });
});
