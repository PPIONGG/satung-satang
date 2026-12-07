import type { Prisma } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FOOD_AND_DRINKS_KEY } from '../src/categories/default-categories';
import { seedDefaultCategories } from '../src/categories/seed-default-categories';
import { householdOfTwo, loggedInAs, MEMBER, PARTNER } from './fixtures';
import { client, resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const SECOND_OF_DECEMBER_IN_BANGKOK = new Date('2026-12-02T05:00:00.000Z');
const TENTH_OF_NOVEMBER_IN_BANGKOK = new Date('2026-11-10T05:00:00.000Z');
const FIRST_DAY_OF_THE_CYCLE_IN_BANGKOK = new Date('2026-11-27T05:00:00.000Z');
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

const clock = new TestClock(SECOND_OF_DECEMBER_IN_BANGKOK);

function storedBudget(row: Pick<Prisma.BudgetUncheckedCreateInput, 'categoryId' | 'updatedById'> & Partial<Prisma.BudgetUncheckedCreateInput>) {
  return { scope: 'PERSONAL' as const, effectiveFrom: new Date('2026-11-27'), amountSatang: 100000, updatedAt: SECOND_OF_DECEMBER_IN_BANGKOK, ...row };
}
let t: TestApp;

beforeAll(async () => {
  t = await startTestApp({ clock });
});
afterAll(() => t.close());
beforeEach(async () => {
  await resetDatabase(t.db);
  clock.set(SECOND_OF_DECEMBER_IN_BANGKOK);
});

interface BudgetRow {
  member: { id: string; displayName: string; slot: number };
  budgetSatang: number | null;
  spentSatang: number;
  remainingSatang: number | null;
  overBudget: boolean;
  dailyAllowanceSatang: number | null;
  spentTodaySatang: number | null;
  todayAgainstDailyAllowanceSatang: number | null;
  savedSatang: number | null;
  yesterday: { date: string; spentSatang: number; againstDailyAllowanceSatang: number } | null;
  dailyFood: {
    date: string;
    spentSatang: number | null;
    againstDailyAllowanceSatang: number | null;
  }[];
}

async function household() {
  const { api, me, partner } = await householdOfTwo(t);
  await seedDefaultCategories(t.db);
  const food = await t.db.category.findUniqueOrThrow({ where: { key: FOOD_AND_DRINKS_KEY } });
  const travel = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'เดินทาง', sortOrder: 5 } });
  const partnerApi = client(t.baseUrl);
  await partnerApi.post('/auth/login', { username: PARTNER.username, password: PARTNER.password });
  const record = async (fields: Record<string, unknown>) => {
    const reply = await api.post('/entries', { title: 'รายการทดสอบ', ...fields });
    expect(reply.status).toBe(201);
    return reply.body.entry as { id: string };
  };
  const meal = (amount: string, fields: Record<string, unknown> = {}) =>
    record({ amount, categoryId: food.id, mealKind: 'MAIN_MEAL', ...fields });
  const setBudget = (memberId: string, amount: unknown, as = api) => as.put(`/food-budget/${memberId}`, { amount });
  const setBudgetOn = async (instant: Date, memberId: string, amount: string) => {
    const today = clock.now();
    clock.set(instant);
    expect((await setBudget(memberId, amount)).status).toBe(200);
    clock.set(today);
  };
  const setCycleStartDay = async (cycleStartDay: number) => {
    expect((await api.put('/settings/cycle-start-day', { cycleStartDay })).status).toBe(200);
  };
  const budgets = async (query = '') => {
    const reply = await api.get(`/food-budget${query}`);
    expect(reply.status).toBe(200);
    const rows = reply.body.members as BudgetRow[];
    return { body: reply.body, mine: rows.find((row) => row.member.id === me.id)!, theirs: rows.find((row) => row.member.id === partner.id)! };
  };
  return { api, partnerApi, me, partner, food, travel, record, meal, setBudget, setBudgetOn, setCycleStartDay, budgets };
}

describe('ตั้งงบค่ากินรายคน', () => {
  it('answers every member with no budget before one is set', async () => {
    const { me, partner, budgets } = await household();

    const { body } = await budgets();

    expect(body.cycle).toMatchObject({ start: '2026-11-27', end: '2026-12-24', days: 28 });
    expect(body.members).toEqual([
      {
        member: { id: me.id, displayName: MEMBER.displayName, slot: 1 },
        budgetSatang: null,
        spentSatang: 0,
        remainingSatang: null,
        overBudget: false,
        dailyAllowanceSatang: null,
        spentTodaySatang: 0,
        todayAgainstDailyAllowanceSatang: null,
        savedSatang: null,
        yesterday: null,
        byMealKind: { mainMealSatang: 0, snackAndDrinkSatang: 0, unspecifiedSatang: 0 },
        bySharing: { sharedMealSatang: 0, soloMealSatang: 0 },
        dailyFood: expect.any(Array),
      },
      {
        member: { id: partner.id, displayName: PARTNER.displayName, slot: 2 },
        budgetSatang: null,
        spentSatang: 0,
        remainingSatang: null,
        overBudget: false,
        dailyAllowanceSatang: null,
        spentTodaySatang: 0,
        todayAgainstDailyAllowanceSatang: null,
        savedSatang: null,
        yesterday: null,
        byMealKind: { mainMealSatang: 0, snackAndDrinkSatang: 0, unspecifiedSatang: 0 },
        bySharing: { sharedMealSatang: 0, soloMealSatang: 0 },
        dailyFood: expect.any(Array),
      },
    ]);
  });

  it('lists the member who is logged in first, and keeps the slot of each member', async () => {
    const { me, partner } = await household();
    const partnerApi = await loggedInAs(t, PARTNER);

    const rows = (await partnerApi.get('/food-budget')).body.members as BudgetRow[];

    expect(rows.map((row) => row.member)).toEqual([
      { id: partner.id, displayName: PARTNER.displayName, slot: 2 },
      { id: me.id, displayName: MEMBER.displayName, slot: 1 },
    ]);
  });

  it('sets the budget of one member and leaves the other without one', async () => {
    const { me, setBudget, budgets } = await household();

    const reply = await setBudget(me.id, '5600');

    expect(reply.status).toBe(200);
    const { mine, theirs } = await budgets();
    expect(mine.budgetSatang).toBe(560000);
    expect(theirs.budgetSatang).toBeNull();
  });

  it('changes a budget that was set, and lets the other member set it', async () => {
    const { partnerApi, me, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');

    const reply = await setBudget(me.id, '4200.50', partnerApi);

    expect(reply.status).toBe(200);
    expect((await budgets()).mine.budgetSatang).toBe(420050);
  });

  it.each([
    ['0', 'AMOUNT_NOT_POSITIVE'],
    ['-100', 'AMOUNT_NOT_POSITIVE'],
    ['abc', 'INVALID_AMOUNT'],
    [5600, 'INVALID_AMOUNT'],
    ['', 'AMOUNT_REQUIRED'],
    [undefined, 'AMOUNT_REQUIRED'],
    ['10000000', 'AMOUNT_TOO_LARGE'],
  ])('refuses %j as a budget and keeps the budget that was set', async (amount, code) => {
    const { me, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');

    const reply = await setBudget(me.id, amount);

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe(code);
    expect((await budgets()).mine.budgetSatang).toBe(560000);
  });

  it.each([UNKNOWN_ID, 'not-a-uuid'])('answers that member %j was not found', async (memberId) => {
    const { setBudget } = await household();

    const reply = await setBudget(memberId, '5600');

    expect(reply.status).toBe(404);
    expect(reply.body).toEqual({ code: 'MEMBER_NOT_FOUND', message: 'ไม่พบสมาชิกคนนี้' });
  });

  it('is closed to visitors without a session', async () => {
    const { me, budgets } = await household();
    const visitor = client(t.baseUrl);

    const read = await visitor.get('/food-budget');
    const write = await visitor.put(`/food-budget/${me.id}`, { amount: '1' });

    expect([read.status, write.status]).toEqual([401, 401]);
    expect((await budgets()).mine.budgetSatang).toBeNull();
  });
});

describe('ค่ากินที่ใช้ไปและงบที่เหลือ', () => {
  it('counts what each member spent on food from their own shares in the cycle', async () => {
    const { me, partner, travel, record, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('300', { splitMethod: 'HALF', date: '2026-11-28' });
    await meal('450', { date: '2026-11-30' });
    await meal('80', { soloMemberId: partner.id, date: '2026-11-27' });
    await meal('999', { date: '2026-11-26' });
    await record({ amount: '700', categoryId: travel.id });
    await record({ type: 'LOAN_OUT', amount: '2000' });
    await record({ type: 'LOAN_REPAYMENT', amount: '300' });

    const { mine, theirs } = await budgets();

    expect(mine).toMatchObject({ budgetSatang: 560000, spentSatang: 60000, remainingSatang: 500000, overBudget: false });
    expect(theirs).toMatchObject({ budgetSatang: null, spentSatang: 23000, remainingSatang: null, overBudget: false });
  });

  it('says so when a member has spent more than the budget of the cycle', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '500');
    await meal('500.01', { date: '2026-11-30' });

    expect((await budgets()).mine).toMatchObject({ spentSatang: 50001, remainingSatang: -1, overBudget: true });
  });

  it('is not over budget when the budget is spent exactly', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '500');
    await meal('500', { date: '2026-11-30' });

    expect((await budgets()).mine).toMatchObject({ remainingSatang: 0, overBudget: false });
  });
});

describe('งบต่อวันและค่ากินของวันนี้', () => {
  it('divides the budget by the days of the cycle', async () => {
    const { me, partner, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await setBudget(partner.id, '1000');

    const { mine, theirs } = await budgets();

    expect(mine.dailyAllowanceSatang).toBe(20000);
    expect(theirs.dailyAllowanceSatang).toBe(3571);
  });

  it('says how far under the daily allowance today is', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('120');
    await meal('100', { splitMethod: 'HALF' });

    expect((await budgets()).mine).toMatchObject({ spentTodaySatang: 17000, todayAgainstDailyAllowanceSatang: 3000 });
  });

  it('says how far over the daily allowance today is', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('250');

    expect((await budgets()).mine).toMatchObject({ spentTodaySatang: 25000, todayAgainstDailyAllowanceSatang: -5000 });
  });

  it('says nothing is left today when today spent the daily allowance exactly', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('200');

    expect((await budgets()).mine).toMatchObject({ spentTodaySatang: 20000, todayAgainstDailyAllowanceSatang: 0 });
  });

  it('keeps the daily allowance, and compares today with it, after an earlier day went over', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('900', { date: '2026-12-01' });
    await meal('170');

    expect((await budgets()).mine).toMatchObject({ dailyAllowanceSatang: 20000, todayAgainstDailyAllowanceSatang: 3000, savedSatang: 10000 });
  });

  it('counts a meal recorded just after midnight in Thailand as today', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('90');
    clock.set(new Date('2026-12-02T17:30:00.000Z'));
    await meal('60');

    expect((await budgets()).mine).toMatchObject({ spentSatang: 15000, spentTodaySatang: 6000 });
  });
});

describe('ผลของแต่ละวัน', () => {
  it('gives each day that ended the daily allowance less what was eaten, under, just right, over, or with no food recorded', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('150', { date: '2026-11-27' });
    await meal('200', { date: '2026-11-28' });
    await meal('260', { date: '2026-11-29' });

    const { mine } = await budgets();

    expect(mine.dailyFood.slice(0, 5)).toEqual([
      { date: '2026-11-27', spentSatang: 15000, againstDailyAllowanceSatang: 5000 },
      { date: '2026-11-28', spentSatang: 20000, againstDailyAllowanceSatang: 0 },
      { date: '2026-11-29', spentSatang: 26000, againstDailyAllowanceSatang: -6000 },
      { date: '2026-11-30', spentSatang: 0, againstDailyAllowanceSatang: 20000 },
      { date: '2026-12-01', spentSatang: 0, againstDailyAllowanceSatang: 20000 },
    ]);
    expect(mine.savedSatang).toBe(39000);
  });

  it('has no result yet for today, and nothing for the days still to come', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '7000');
    await meal('90');

    const { mine } = await budgets();

    expect(mine.dailyFood[5]).toEqual({ date: '2026-12-02', spentSatang: 9000, againstDailyAllowanceSatang: null });
    expect(mine.dailyFood[6]).toEqual({ date: '2026-12-03', spentSatang: null, againstDailyAllowanceSatang: null });
  });

  it('adds up, day by day, to the saved amount of the member', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '7000');
    await meal('300', { date: '2026-11-27' });
    await meal('100', { date: '2026-11-28' });
    await meal('410.25', { date: '2026-11-30' });

    const { mine } = await budgets();
    const savedDayByDay = mine.dailyFood.reduce((total, day) => total + (day.againstDailyAllowanceSatang ?? 0), 0);

    expect(mine.savedSatang).toBe(43975);
    expect(savedDayByDay).toBe(43975);
  });
});

describe('ประหยัดได้', () => {
  it('counts every day without food before today as saved in full', async () => {
    const { me, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');

    expect((await budgets()).mine.savedSatang).toBe(100000);
  });

  it('goes below zero after a day that went over by more than the days before saved, and leaves today out until the day is over', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('1200', { date: '2026-11-28' });
    await meal('50');

    expect((await budgets()).mine).toMatchObject({ savedSatang: -20000, todayAgainstDailyAllowanceSatang: 15000 });

    clock.advanceDays(1);

    expect((await budgets()).mine.savedSatang).toBe(-5000);
  });

  it('counts only the member own share of a meal eaten together', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('300', { splitMethod: 'HALF', date: '2026-11-27' });
    clock.set(new Date('2026-11-28T05:00:00.000Z'));

    expect((await budgets()).mine.savedSatang).toBe(5000);
  });

  it('works the whole cycle out again when a meal is recorded late, edited, or deleted', async () => {
    const { api, me, food, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');

    const late = await meal('300', { date: '2026-11-28' });

    expect((await budgets()).mine.savedSatang).toBe(70000);

    const edited = await api.put(`/entries/${late.id}`, {
      type: 'EXPENSE',
      amount: '150',
      categoryId: food.id,
      mealKind: 'MAIN_MEAL',
      title: 'รายการทดสอบ',
      date: '2026-11-28',
    });
    expect(edited.status).toBe(200);

    expect((await budgets()).mine.savedSatang).toBe(85000);

    expect((await api.delete(`/entries/${late.id}`)).status).toBe(204);

    expect((await budgets()).mine.savedSatang).toBe(100000);
  });

  it('gives a budget changed mid-cycle a new daily allowance for the whole cycle, the days that ended too', async () => {
    const { me, meal, setBudget, setBudgetOn, budgets } = await household();
    await setBudgetOn(new Date('2026-11-28T05:00:00.000Z'), me.id, '5600');
    await meal('220', { date: '2026-11-29' });

    await setBudget(me.id, '7000');

    const { mine } = await budgets();
    expect(mine).toMatchObject({ dailyAllowanceSatang: 25000, savedSatang: 103000 });
    expect(mine.dailyFood[0].againstDailyAllowanceSatang).toBe(25000);
    expect(mine.dailyFood[2].againstDailyAllowanceSatang).toBe(3000);
  });

  it('is the budget less what was spent in a cycle that has ended', async () => {
    const { me, meal, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '3100');
    await meal('50', { date: '2026-11-20' });

    expect((await budgets('?cycle=2026-11-01')).mine).toMatchObject({ remainingSatang: 305000, savedSatang: 305000 });
  });

  it('is below zero by what a cycle that has ended went over budget', async () => {
    const { me, meal, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '3100');
    await meal('3200', { date: '2026-11-26' });

    expect((await budgets('?cycle=2026-11-01')).mine).toMatchObject({ overBudget: true, remainingSatang: -10000, savedSatang: -10000 });
  });

  it('is the budget less what was spent in a cycle that has ended, even when the budget does not divide evenly into days', async () => {
    const { me, meal, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '1000');
    await meal('50', { date: '2026-11-20' });

    const { mine } = await budgets('?cycle=2026-11-01');
    const savedDayByDay = mine.dailyFood.reduce((total, day) => total + (day.againstDailyAllowanceSatang ?? 0), 0);

    expect(mine).toMatchObject({ dailyAllowanceSatang: 3226, savedSatang: 95000 });
    expect(mine.dailyFood[0].againstDailyAllowanceSatang).toBe(3226);
    expect(mine.dailyFood[30]).toEqual({ date: '2026-11-26', spentSatang: 0, againstDailyAllowanceSatang: 3220 });
    expect(savedDayByDay).toBe(95000);
  });

  it('compares today with the daily allowance on the last day of the cycle, even when the budget does not divide evenly into days', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '1000');
    clock.set(new Date('2026-12-24T05:00:00.000Z'));
    await meal('30');

    const { mine } = await budgets();

    expect(mine).toMatchObject({ dailyAllowanceSatang: 3571, todayAgainstDailyAllowanceSatang: 571, savedSatang: 96417 });
    expect(mine.dailyFood[27]).toEqual({ date: '2026-12-24', spentSatang: 3000, againstDailyAllowanceSatang: null });
  });

  it('counts the last day of a cycle that has ended', async () => {
    const { me, meal, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '3100');
    await meal('50', { date: '2026-11-26' });

    const { mine } = await budgets('?cycle=2026-11-01');

    expect(mine.dailyFood).toHaveLength(31);
    expect(mine.dailyFood[30]).toEqual({ date: '2026-11-26', spentSatang: 5000, againstDailyAllowanceSatang: 5000 });
    expect(mine.savedSatang).toBe(305000);
  });

  it('is nothing yet in a cycle that has not started', async () => {
    const { me, setBudget, budgets } = await household();
    await setBudget(me.id, '3300');

    const { mine } = await budgets('?cycle=2026-12-25');

    expect(mine.savedSatang).toBe(0);
    expect(mine.dailyFood.every((day) => day.spentSatang === null && day.againstDailyAllowanceSatang === null)).toBe(true);
  });

  it('is nothing, with only what was spent each day, for a member without a budget', async () => {
    const { meal, budgets } = await household();
    await meal('80', { date: '2026-11-28' });
    await meal('40');

    const { mine } = await budgets();

    expect(mine).toMatchObject({ budgetSatang: null, savedSatang: null, spentTodaySatang: 4000, todayAgainstDailyAllowanceSatang: null });
    expect(mine.dailyFood[1]).toEqual({ date: '2026-11-28', spentSatang: 8000, againstDailyAllowanceSatang: null });
  });
});

describe('ผลของเมื่อวาน', () => {
  it('is the daily allowance less what the member ate the day before today, from their own share only', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('100', { date: '2026-12-01' });
    await meal('100', { date: '2026-12-01', splitMethod: 'HALF' });
    await meal('900', { date: '2026-11-30' });
    await meal('40');

    expect((await budgets()).mine.yesterday).toEqual({ date: '2026-12-01', spentSatang: 15000, againstDailyAllowanceSatang: 5000 });
  });

  it('is below zero when yesterday went over, and the whole daily allowance when no food was recorded', async () => {
    const { me, partner, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await setBudget(partner.id, '5600');
    await meal('260', { date: '2026-12-01' });

    const { mine, theirs } = await budgets();

    expect(mine.yesterday).toEqual({ date: '2026-12-01', spentSatang: 26000, againstDailyAllowanceSatang: -6000 });
    expect(theirs.yesterday).toEqual({ date: '2026-12-01', spentSatang: 0, againstDailyAllowanceSatang: 20000 });
  });

  it('comes from the last day of the cycle before on the first day of a cycle, against the budget of that cycle', async () => {
    const { me, meal, setBudget, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '1000');
    clock.set(FIRST_DAY_OF_THE_CYCLE_IN_BANGKOK);
    await setBudget(me.id, '5600');
    await meal('30', { date: '2026-11-26' });
    await meal('500', { date: '2026-11-25' });

    const { body, mine } = await budgets();

    expect(body.today).toBe('2026-11-27');
    expect(mine.dailyAllowanceSatang).toBe(20000);
    expect(mine.yesterday).toEqual({ date: '2026-11-26', spentSatang: 3000, againstDailyAllowanceSatang: 220 });
  });

  it('is nothing on the first day of a cycle when the cycle before had no food budget', async () => {
    const { me, meal, setBudget, budgets } = await household();
    clock.set(FIRST_DAY_OF_THE_CYCLE_IN_BANGKOK);
    await setBudget(me.id, '5600');
    await meal('30', { date: '2026-11-26' });

    expect((await budgets()).mine.yesterday).toBeNull();
  });

  it('is nothing for a member without a food budget', async () => {
    const { meal, budgets } = await household();
    await meal('80', { date: '2026-12-01' });

    expect((await budgets()).mine.yesterday).toBeNull();
  });

  it('is nothing in a cycle that has ended, and in a cycle that has not started', async () => {
    const { me, meal, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '3100');
    await meal('50', { date: '2026-11-25' });
    await meal('50', { date: '2026-12-01' });

    expect((await budgets('?cycle=2026-11-01')).mine.yesterday).toBeNull();
    expect((await budgets('?cycle=2026-12-25')).mine.yesterday).toBeNull();
  });
});

describe('ค่าที่เลิกส่ง', () => {
  it('no longer answers the remaining daily allowance, what is still spendable, what was deducted, or the daily values of the old rule', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('300', { date: '2026-11-27' });

    const { mine } = await budgets();

    for (const field of [
      'remainingDailyAllowanceSatang',
      'todayAgainstRemainingDailyAllowanceSatang',
      'spendableSatang',
      'savedDeductedSatang',
      'expectedSpentSatang',
      'againstExpectedSatang',
    ]) {
      expect(mine).not.toHaveProperty(field);
    }
    for (const field of ['remainingDailyAllowanceSatang', 'againstRemainingDailyAllowanceSatang', 'savedSatang', 'refilledSatang']) {
      expect(mine.dailyFood[0]).not.toHaveProperty(field);
    }
  });
});

describe('งบค่ากินของรอบบัญชีอื่น', () => {
  it('shows a cycle that has ended with what was spent, and nothing about today', async () => {
    const { me, meal, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '3100');
    await meal('999', { date: '2026-11-26' });
    await meal('70');

    const { body, mine } = await budgets('?cycle=2026-11-01');

    expect(body.cycle).toMatchObject({ start: '2026-10-27', end: '2026-11-26', days: 31 });
    expect(mine).toMatchObject({
      budgetSatang: 310000,
      spentSatang: 99900,
      remainingSatang: 210100,
      dailyAllowanceSatang: 10000,
      spentTodaySatang: null,
      todayAgainstDailyAllowanceSatang: null,
    });
  });

  it('refuses a date that is not a date', async () => {
    const { api } = await household();

    const reply = await api.get('/food-budget?cycle=2026-02-30');

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_DATE', message: 'วันที่ไม่ถูกต้อง' });
  });
});

describe('ค่ากินรายวัน', () => {
  it('lists every day of the cycle with what the member spent on food, and nothing for days still to come', async () => {
    const { budgets } = await household();

    const { mine } = await budgets();

    expect(mine.dailyFood).toHaveLength(28);
    expect(mine.dailyFood[0]).toMatchObject({ date: '2026-11-27', spentSatang: 0 });
    expect(mine.dailyFood[5]).toMatchObject({ date: '2026-12-02', spentSatang: 0 });
    expect(mine.dailyFood[6]).toMatchObject({ date: '2026-12-03', spentSatang: null });
  });

  it('counts only each member own share of a meal eaten together', async () => {
    const { meal, budgets } = await household();
    await meal('300', { splitMethod: 'HALF', date: '2026-11-28' });
    await meal('45', { date: '2026-11-28' });

    const { mine, theirs } = await budgets();

    expect(mine.dailyFood[1]).toMatchObject({ date: '2026-11-28', spentSatang: 19500 });
    expect(theirs.dailyFood[1]).toMatchObject({ date: '2026-11-28', spentSatang: 15000 });
  });

  it('puts a meal recorded just after midnight in Thailand on the new Thai day', async () => {
    const { meal, budgets } = await household();
    clock.set(new Date('2026-12-01T17:30:00.000Z'));
    await meal('60');

    const { mine } = await budgets();

    expect(mine.dailyFood[4]).toMatchObject({ date: '2026-12-01', spentSatang: 0 });
    expect(mine.dailyFood[5]).toMatchObject({ date: '2026-12-02', spentSatang: 6000 });
  });

  it('leaves out other categories, and adds up to the food spent in the cycle', async () => {
    const { travel, record, meal, budgets } = await household();
    await meal('120.50', { date: '2026-11-27' });
    await meal('80', { date: '2026-11-30', splitMethod: 'HALF' });
    await meal('999', { date: '2026-11-26' });
    await record({ amount: '700', categoryId: travel.id, date: '2026-11-30' });

    const { mine } = await budgets();
    const sum = mine.dailyFood.reduce((total, day) => total + (day.spentSatang ?? 0), 0);

    expect(mine.dailyFood[3]).toMatchObject({ date: '2026-11-30', spentSatang: 4000 });
    expect(mine.spentSatang).toBe(16050);
    expect(sum).toBe(16050);
  });
});

describe('วันนี้ของงบค่ากิน', () => {
  it('names today when it is in the cycle, and nothing for another cycle', async () => {
    const { budgets } = await household();

    expect((await budgets()).body.today).toBe('2026-12-02');
    expect((await budgets('?cycle=2026-11-01')).body.today).toBeNull();
  });
});

describe('การปัดเศษของงบต่อวัน', () => {
  it('rounds half a satang a day up', async () => {
    const { me, setBudget, budgets } = await household();
    await setBudget(me.id, '100.10');

    expect((await budgets()).mine.dailyAllowanceSatang).toBe(358);
  });
});

describe('รอบบัญชีที่ยังไม่เริ่ม', () => {
  it('shows the budget and the daily allowance, and nothing about today', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '3300');
    await meal('70');

    const { body, mine } = await budgets('?cycle=2026-12-25');

    expect(body.cycle).toMatchObject({ start: '2026-12-25', end: '2027-01-26', days: 33 });
    expect(mine).toMatchObject({
      budgetSatang: 330000,
      spentSatang: 0,
      remainingSatang: 330000,
      dailyAllowanceSatang: 10000,
      spentTodaySatang: null,
      todayAgainstDailyAllowanceSatang: null,
    });
  });
});

describe('งบอื่นที่ไม่ใช่งบค่ากินรายคน', () => {
  it('does not take a household budget, or a budget of another category, for a personal food budget', async () => {
    const { me, travel, budgets } = await household();
    const food = await t.db.category.findUniqueOrThrow({ where: { key: FOOD_AND_DRINKS_KEY } });
    await t.db.budget.create({ data: storedBudget({ categoryId: food.id, scope: 'HOUSEHOLD', amountSatang: 900000, updatedById: me.id }) });
    await t.db.budget.create({ data: storedBudget({ categoryId: travel.id, memberId: me.id, amountSatang: 200000, updatedById: me.id }) });

    const { mine, theirs } = await budgets();

    expect([mine.budgetSatang, theirs.budgetSatang]).toEqual([null, null]);
  });
});

describe('คำขอตั้งงบที่ผิดปกติ', () => {
  it('asks for an amount when the request has no body', async () => {
    const { api, me } = await household();
    const cookie = [...api.cookies()].map(([name, value]) => `${name}=${value}`).join('; ');

    const res = await fetch(`${t.baseUrl}/food-budget/${me.id}`, { method: 'PUT', headers: { cookie } });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code: 'AMOUNT_REQUIRED', message: 'กรอกจำนวนเงิน' });
  });

  it('says the food category is missing when the default categories were never created', async () => {
    const { api, me } = await householdOfTwo(t);

    const reply = await api.put(`/food-budget/${me.id}`, { amount: '5600' });

    expect(reply.status).toBe(409);
    expect(reply.body.code).toBe('FOOD_CATEGORY_MISSING');
  });

  it('keeps one budget when both members set it for the first time at once', async () => {
    const { api, partnerApi, me, budgets } = await household();

    const replies = await Promise.all(
      Array.from({ length: 8 }, (_, round) => (round % 2 === 0 ? api : partnerApi).put(`/food-budget/${me.id}`, { amount: '5600' })),
    );

    expect(replies.map((reply) => reply.status)).toEqual(Array.from({ length: 8 }, () => 200));
    expect((await budgets()).mine.budgetSatang).toBe(560000);
    expect(await t.db.budget.count()).toBe(1);
  });
});

describe('ประวัติของงบค่ากิน', () => {
  it('gives a budget changed mid-cycle to the whole current cycle and the cycles after, and keeps the old budget for cycles before', async () => {
    const { me, meal, setBudget, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '3100');
    await meal('450', { date: '2026-11-30' });

    const reply = await setBudget(me.id, '5600');

    expect(reply.status).toBe(200);
    const { body, mine } = await budgets();
    expect(body.cycle).toMatchObject({ start: '2026-11-27', end: '2026-12-24' });
    expect(mine).toMatchObject({ budgetSatang: 560000, dailyAllowanceSatang: 20000, savedSatang: 55000 });
    expect(mine.dailyFood[3]).toEqual({ date: '2026-11-30', spentSatang: 45000, againstDailyAllowanceSatang: -25000 });
    expect((await budgets('?cycle=2026-11-01')).mine).toMatchObject({ budgetSatang: 310000, dailyAllowanceSatang: 10000 });
    expect((await budgets('?cycle=2026-10-01')).mine.budgetSatang).toBeNull();
    expect((await budgets('?cycle=2026-12-25')).mine.budgetSatang).toBe(560000);
  });

  it('takes the last of two changes made in the same cycle, and leaves the cycle before without a budget', async () => {
    const { partnerApi, me, setBudget, setBudgetOn, budgets } = await household();
    await setBudgetOn(new Date('2026-11-28T05:00:00.000Z'), me.id, '5600');

    await setBudget(me.id, '4200.50', partnerApi);

    expect((await budgets()).mine.budgetSatang).toBe(420050);
    expect((await budgets('?cycle=2026-11-01')).mine.budgetSatang).toBeNull();
  });

  it('keeps a change in the cycle it was made in, and the cycle before on the old budget, after the cycle start day moves earlier', async () => {
    const { me, setBudget, setBudgetOn, setCycleStartDay, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '3100');
    await setBudget(me.id, '5600');

    await setCycleStartDay(25);

    const { body, mine } = await budgets();
    expect(body.cycle).toMatchObject({ start: '2026-11-25', end: '2026-12-24' });
    expect(mine.budgetSatang).toBe(560000);
    const before = await budgets('?cycle=2026-11-01');
    expect(before.body.cycle).toMatchObject({ start: '2026-10-23', end: '2026-11-24' });
    expect(before.mine.budgetSatang).toBe(310000);
  });

  it('keeps a change in the cycle it was made in, and the cycle before on the old budget, after the cycle start day moves later', async () => {
    const { me, setBudget, setBudgetOn, setCycleStartDay, budgets } = await household();
    await setCycleStartDay(25);
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '3100');
    await setBudget(me.id, '5600');

    await setCycleStartDay(27);

    const { body, mine } = await budgets();
    expect(body.cycle).toMatchObject({ start: '2026-11-27', end: '2026-12-24' });
    expect(mine.budgetSatang).toBe(560000);
    const before = await budgets('?cycle=2026-11-01');
    expect(before.body.cycle).toMatchObject({ start: '2026-10-27', end: '2026-11-26' });
    expect(before.mine.budgetSatang).toBe(310000);
    expect((await budgets('?cycle=2026-10-01')).mine.budgetSatang).toBeNull();
  });

  it('takes a change made after the cycle start day moved earlier over the change made before it', async () => {
    const { me, setBudget, setCycleStartDay, budgets } = await household();
    await setBudget(me.id, '5600');
    await setCycleStartDay(25);
    clock.advanceDays(1);

    await setBudget(me.id, '4000');

    expect((await budgets()).mine.budgetSatang).toBe(400000);
    await setCycleStartDay(27);
    expect((await budgets()).mine.budgetSatang).toBe(400000);
  });

  it('has no budget from the cycle a budget was removed in, keeps it in the cycles before, and takes a budget set again', async () => {
    const { me, food, setBudget, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '3100');
    await t.db.budget.create({
      data: storedBudget({
        categoryId: food.id,
        memberId: me.id,
        effectiveFrom: new Date('2026-12-01'),
        amountSatang: null,
        dailyAllowanceEnabled: true,
        updatedById: me.id,
        updatedAt: new Date('2026-12-01T05:00:00.000Z'),
      }),
    });

    expect((await budgets()).mine.budgetSatang).toBeNull();
    expect((await budgets('?cycle=2026-11-01')).mine.budgetSatang).toBe(310000);

    await setBudget(me.id, '5600');

    expect((await budgets()).mine.budgetSatang).toBe(560000);
  });

  it.each([
    ['personal budget', 'PERSONAL', true],
    ['household budget', 'HOUSEHOLD', false],
  ] as const)('refuses a second %s of one category with the same effective date', async (_, scope, ofMember) => {
    const { me, travel } = await household();
    const budget = storedBudget({ categoryId: travel.id, scope, memberId: ofMember ? me.id : null, updatedById: me.id });
    await t.db.budget.create({ data: budget });

    await expect(t.db.budget.create({ data: { ...budget, amountSatang: 200000 } })).rejects.toMatchObject({ code: 'P2002' });
    await t.db.budget.create({ data: { ...budget, effectiveFrom: new Date('2026-12-25') } });
    expect(await t.db.budget.count()).toBe(2);
  });
});
