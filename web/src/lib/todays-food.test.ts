import { describe, expect, it } from 'vitest';
import { todayAgainstAllowance } from './todays-food';

const BAHT = 100;

describe('todayAgainstAllowance', () => {
  it('says how far today went over what it could use', () => {
    expect(todayAgainstAllowance(-45 * BAHT)).toEqual({ over: true, text: 'เกินที่ใช้ได้วันนี้ ฿45' });
  });

  it('says what today can still use, including when today used exactly all of it', () => {
    expect(todayAgainstAllowance(30 * BAHT)).toEqual({ over: false, text: 'วันนี้ยังใช้ได้อีก ฿30' });
    expect(todayAgainstAllowance(0)).toEqual({ over: false, text: 'วันนี้ยังใช้ได้อีก ฿0' });
  });

  it('has nothing to say without a budget or outside today', () => {
    expect(todayAgainstAllowance(null)).toBeNull();
  });
});
