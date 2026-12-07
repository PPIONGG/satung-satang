import { describe, expect, it } from 'vitest';
import type { DailyFood, MemberFoodBudget } from './api';
import { cycleStateOf, eatenShareOfDailyAllowance, type FoodHeroRow, foodHeroOf, heroFigureSize, savedPhrase, sideFigureFitsFullSize, yesterdayPhrase } from './food-hero';

const BAHT = 100;

function row(fields: Partial<FoodHeroRow> = {}): FoodHeroRow {
  return {
    budgetSatang: 5600 * BAHT,
    spentSatang: 900 * BAHT,
    remainingSatang: 4700 * BAHT,
    dailyAllowanceSatang: 200 * BAHT,
    spentTodaySatang: 80 * BAHT,
    todayAgainstDailyAllowanceSatang: 120 * BAHT,
    ...fields,
  };
}

const WITHOUT_BUDGET = { budgetSatang: null, remainingSatang: null, dailyAllowanceSatang: null, todayAgainstDailyAllowanceSatang: null };
const OUTSIDE_TODAY = { spentTodaySatang: null, todayAgainstDailyAllowanceSatang: null };

function member(dailyFood: DailyFood[]): Pick<MemberFoodBudget, 'dailyFood'> {
  return { dailyFood };
}

describe('cycleStateOf', () => {
  const ended = { date: '2026-11-01', spentSatang: 0, againstDailyAllowanceSatang: 100 * BAHT };
  const notYet = { date: '2026-12-26', spentSatang: null, againstDailyAllowanceSatang: null };

  it('is the current cycle when today is in it', () => {
    expect(cycleStateOf({ today: '2026-12-02', members: [member([ended, notYet])] })).toBe('current');
  });

  it('is a cycle that has ended when today is outside it and its days have passed', () => {
    expect(cycleStateOf({ today: null, members: [member([ended, ended])] })).toBe('ended');
  });

  it('is a cycle that has not started when today is outside it and none of its days has come', () => {
    expect(cycleStateOf({ today: null, members: [member([notYet, notYet])] })).toBe('upcoming');
  });

  it('is a cycle that has ended when the household has no members to tell by', () => {
    expect(cycleStateOf({ today: null, members: [] })).toBe('ended');
  });
});

describe('foodHeroOf', () => {
  it('says how much today can still eat, with what was eaten against the daily allowance', () => {
    expect(foodHeroOf(row(), 'current')).toEqual({
      kind: 'today',
      phrase: { label: 'วันนี้กินได้อีก', amount: '฿120', over: false },
      eatenShare: 0.4,
      eaten: '฿80',
      dailyAllowance: '฿200',
      count: { kind: 'left', amountSatang: 120 * BAHT, firstFromSatang: 200 * BAHT },
      budgetSatang: 5600 * BAHT,
      dailyAllowanceSatang: 200 * BAHT,
      figureSize: 'short',
    });
  });

  it('counts how far over from zero up, and what is left from the daily allowance down', () => {
    const over = foodHeroOf(row({ spentTodaySatang: 250.5 * BAHT, todayAgainstDailyAllowanceSatang: -50.5 * BAHT }), 'current');
    const exactly = foodHeroOf(row({ spentTodaySatang: 200 * BAHT, todayAgainstDailyAllowanceSatang: 0 }), 'current');

    expect(over).toMatchObject({ count: { kind: 'over', amountSatang: 50.5 * BAHT, firstFromSatang: 0 } });
    expect(exactly).toMatchObject({ count: { kind: 'left', amountSatang: 0, firstFromSatang: 200 * BAHT } });
  });

  it('sizes the today figure for the longest amount it will show while counting, so the size never jumps', () => {
    const countingDown = foodHeroOf(row({ dailyAllowanceSatang: 1200 * BAHT, spentTodaySatang: 1150 * BAHT, todayAgainstDailyAllowanceSatang: 50 * BAHT }), 'current');
    const farOver = foodHeroOf(row({ spentTodaySatang: 1400 * BAHT, todayAgainstDailyAllowanceSatang: -1200 * BAHT }), 'current');

    expect(countingDown).toMatchObject({ phrase: { amount: '฿50' }, figureSize: 'medium' });
    expect(farOver).toMatchObject({ phrase: { amount: '฿1,200' }, figureSize: 'medium' });
  });

  it('says today went over, in the over colour, once today passed the daily allowance', () => {
    const hero = foodHeroOf(row({ spentTodaySatang: 250.5 * BAHT, todayAgainstDailyAllowanceSatang: -50.5 * BAHT }), 'current');

    expect(hero).toMatchObject({ kind: 'today', phrase: { label: 'วันนี้กินเกิน', amount: '฿50.50', over: true }, eatenShare: 1, eaten: '฿250.50' });
  });

  it('still says today can eat ฿0 more, not over, when today ate the daily allowance exactly', () => {
    const hero = foodHeroOf(row({ spentTodaySatang: 200 * BAHT, todayAgainstDailyAllowanceSatang: 0 }), 'current');

    expect(hero).toMatchObject({ kind: 'today', phrase: { label: 'วันนี้กินได้อีก', amount: '฿0', over: false }, eatenShare: 1 });
  });

  it('says the whole daily allowance is left when nothing was eaten today', () => {
    const hero = foodHeroOf(row({ spentTodaySatang: 0, todayAgainstDailyAllowanceSatang: 200 * BAHT }), 'current');

    expect(hero).toMatchObject({ kind: 'today', phrase: { label: 'วันนี้กินได้อีก', amount: '฿200', over: false }, eatenShare: 0, eaten: '฿0' });
  });

  it('treats a row that lacks any one of the budget, the daily allowance or what is left as having no budget', () => {
    for (const missing of ['budgetSatang', 'dailyAllowanceSatang', 'remainingSatang'] as const) {
      expect(foodHeroOf(row({ [missing]: null }), 'current').kind).toBe('no-budget');
    }
  });

  it('shows the result of the cycle instead of today when either of the today figures is missing', () => {
    expect(foodHeroOf(row({ todayAgainstDailyAllowanceSatang: null }), 'current').kind).toBe('ended');
    expect(foodHeroOf(row({ spentTodaySatang: null }), 'current').kind).toBe('ended');
  });

  it('says no food budget is set yet in the current cycle, with a hint and what was spent', () => {
    expect(foodHeroOf(row(WITHOUT_BUDGET), 'current')).toEqual({
      kind: 'no-budget',
      title: 'ยังไม่ได้ตั้งงบค่ากิน',
      hint: 'ตั้งงบแล้วจะเห็นว่าวันนี้กินได้อีกเท่าไร',
      spent: 'กินไป ฿900 ในรอบนี้',
    });
  });

  it('leaves out what was spent when nothing was, and the hint outside the current cycle', () => {
    expect(foodHeroOf(row({ ...WITHOUT_BUDGET, spentSatang: 0 }), 'current')).toMatchObject({ spent: null });
    expect(foodHeroOf(row(WITHOUT_BUDGET), 'upcoming')).toMatchObject({ title: 'ยังไม่ได้ตั้งงบค่ากิน', hint: null });
  });

  it('says a cycle that has ended had no food budget', () => {
    expect(foodHeroOf(row({ ...WITHOUT_BUDGET, ...OUTSIDE_TODAY }), 'ended')).toMatchObject({
      kind: 'no-budget',
      title: 'รอบนี้ไม่ได้ตั้งงบค่ากิน',
      hint: null,
    });
  });

  it('shows the daily allowance and the budget of a cycle that has not started', () => {
    expect(foodHeroOf(row({ ...OUTSIDE_TODAY, spentSatang: 0, remainingSatang: 5600 * BAHT }), 'upcoming')).toEqual({
      kind: 'upcoming',
      label: 'รอบนี้ยังไม่เริ่ม · งบต่อวัน',
      amount: '฿200',
      budget: '฿5,600',
    });
  });

  it('says what a cycle that has ended saved', () => {
    expect(foodHeroOf(row(OUTSIDE_TODAY), 'ended')).toEqual({
      kind: 'ended',
      phrase: { label: 'รอบนี้ประหยัดได้', amount: '฿4,700', over: false },
      spent: '฿900',
      budget: '฿5,600',
      dailyAllowance: '฿200',
      budgetSatang: 5600 * BAHT,
      dailyAllowanceSatang: 200 * BAHT,
    });
  });

  it('says how far over budget a cycle that has ended went, in the over colour', () => {
    const hero = foodHeroOf(row({ ...OUTSIDE_TODAY, spentSatang: 5700.25 * BAHT, remainingSatang: -100.25 * BAHT }), 'ended');

    expect(hero).toMatchObject({ kind: 'ended', phrase: { label: 'รอบนี้เกินงบ', amount: '฿100.25', over: true } });
  });

  it('says a cycle that has ended saved ฿0, not over, when it spent the budget exactly', () => {
    const hero = foodHeroOf(row({ ...OUTSIDE_TODAY, spentSatang: 5600 * BAHT, remainingSatang: 0 }), 'ended');

    expect(hero).toMatchObject({ kind: 'ended', phrase: { label: 'รอบนี้ประหยัดได้', amount: '฿0', over: false } });
  });
});

describe('eatenShareOfDailyAllowance', () => {
  it('is the part of the daily allowance eaten so far', () => {
    expect(eatenShareOfDailyAllowance(50 * BAHT, 200 * BAHT)).toBe(0.25);
  });

  it('stops at the whole line once today is over', () => {
    expect(eatenShareOfDailyAllowance(900 * BAHT, 200 * BAHT)).toBe(1);
  });

  it('is nothing before anything was eaten', () => {
    expect(eatenShareOfDailyAllowance(0, 200 * BAHT)).toBe(0);
  });

  it('is the whole line for any food against a daily allowance that rounds to nothing, and nothing without food', () => {
    expect(eatenShareOfDailyAllowance(1, 0)).toBe(1);
    expect(eatenShareOfDailyAllowance(0, 0)).toBe(0);
  });
});

describe('savedPhrase', () => {
  it('says what the cycle saved so far', () => {
    expect(savedPhrase(350 * BAHT)).toEqual({ label: 'รอบนี้ประหยัดได้', amount: '฿350', over: false });
  });

  it('says the cycle ate too much, in the over colour, once saved is below zero', () => {
    expect(savedPhrase(-40.5 * BAHT)).toEqual({ label: 'รอบนี้กินเกินไป', amount: '฿40.50', over: true });
  });

  it('says ฿0 saved, not over, at exactly zero', () => {
    expect(savedPhrase(0)).toEqual({ label: 'รอบนี้ประหยัดได้', amount: '฿0', over: false });
  });
});

describe('yesterdayPhrase', () => {
  const yesterday = (spentSatang: number, againstDailyAllowanceSatang: number) => ({ date: '2026-12-01', spentSatang, againstDailyAllowanceSatang });

  it('says what yesterday saved and ate', () => {
    expect(yesterdayPhrase(yesterday(150 * BAHT, 50 * BAHT))).toEqual({ label: 'เมื่อวานประหยัด', amount: '฿50', over: false, note: 'กิน ฿150' });
  });

  it('says yesterday ate just the daily allowance', () => {
    expect(yesterdayPhrase(yesterday(200 * BAHT, 0))).toEqual({ label: 'เมื่อวาน', amount: 'กินพอดี', over: false, note: 'กิน ฿200' });
  });

  it('says how far over yesterday went, in the over colour', () => {
    expect(yesterdayPhrase(yesterday(260.5 * BAHT, -60.5 * BAHT))).toEqual({ label: 'เมื่อวานกินเกิน', amount: '฿60.50', over: true, note: 'กิน ฿260.50' });
  });

  it('has a dash for a first day whose previous cycle had no food budget, and says why', () => {
    expect(yesterdayPhrase(null)).toEqual({ label: 'เมื่อวาน', amount: '—', over: false, note: 'รอบก่อนไม่มีงบค่ากิน' });
  });

  it('says no food was recorded yesterday, and counts the whole day as saved', () => {
    expect(yesterdayPhrase(yesterday(0, 200 * BAHT))).toEqual({ label: 'เมื่อวานประหยัด', amount: '฿200', over: false, note: 'ไม่ได้จดค่ากิน' });
  });
});

describe('heroFigureSize', () => {
  it('is largest for amounts up to five characters', () => {
    expect(heroFigureSize('฿0')).toBe('short');
    expect(heroFigureSize('฿1,20')).toBe('short');
  });

  it('steps down for amounts of six and seven characters', () => {
    expect(heroFigureSize('฿1,200')).toBe('medium');
    expect(heroFigureSize('฿12,000')).toBe('medium');
  });

  it('is smallest from eight characters on', () => {
    expect(heroFigureSize('฿1,200.50')).toBe('long');
    expect(heroFigureSize('฿120,000')).toBe('long');
  });
});

describe('sideFigureFitsFullSize', () => {
  it('keeps the full size for amounts up to six characters, which fit half a phone screen', () => {
    expect(sideFigureFitsFullSize('฿0')).toBe(true);
    expect(sideFigureFitsFullSize('฿2,500')).toBe(true);
  });

  it('gives way from seven characters on, such as an amount with satang', () => {
    expect(sideFigureFitsFullSize('฿308.60')).toBe(false);
    expect(sideFigureFitsFullSize('กินพอดี')).toBe(false);
  });
});
