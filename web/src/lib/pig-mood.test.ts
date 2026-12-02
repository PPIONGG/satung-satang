import { describe, expect, it } from 'vitest';
import { pigMood } from './pig-mood';

const percent = (value: number) => value * 100;

describe('pigMood', () => {
  it('is glad from a 40% savings rate up, and says how much is saved', () => {
    expect(pigMood(percent(40))).toEqual({ mood: 'glad', message: 'ออมไว้ได้ 40% แล้ว อ้วนท้วนสบายใจ' });
    expect(pigMood(percent(75.5)).message).toBe('ออมไว้ได้ 75.50% แล้ว อ้วนท้วนสบายใจ');
  });

  it('is coping from 20% up to just under 40%', () => {
    expect(pigMood(percent(20))).toEqual({ mood: 'coping', message: 'ยังพอไหว ค่อย ๆ ใช้นะ' });
    expect(pigMood(percent(40) - 1).mood).toBe('coping');
  });

  it('is worried just under 20%, and when the balance has gone negative', () => {
    expect(pigMood(percent(20) - 1)).toEqual({ mood: 'worried', message: 'เหลือน้อยแล้ว ช่วยกันประหยัดหน่อย' });
    expect(pigMood(percent(-35)).mood).toBe('worried');
  });

  it('is coping when the cycle has no income yet, so there is no savings rate', () => {
    expect(pigMood(null).mood).toBe('coping');
  });
});
