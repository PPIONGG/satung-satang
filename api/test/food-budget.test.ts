import type { Prisma } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FOOD_AND_DRINKS_KEY } from '../src/categories/default-categories';
import { seedDefaultCategories } from '../src/categories/seed-default-categories';
import { householdOfTwo, loggedInAs, MEMBER, PARTNER } from './fixtures';
import { client, resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const SECOND_OF_DECEMBER_IN_BANGKOK = new Date('2026-12-02T05:00:00.000Z');
const TENTH_OF_NOVEMBER_IN_BANGKOK = new Date('2026-11-10T05:00:00.000Z');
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
  todayAgainstRemainingDailyAllowanceSatang: number | null;
  remainingDailyAllowanceSatang: number | null;
  savedSatang: number | null;
  spendableSatang: number | null;
  savedDeductedSatang: number | null;
  dailyFood: {
    date: string;
    spentSatang: number | null;
    remainingDailyAllowanceSatang: number | null;
    againstRemainingDailyAllowanceSatang: number | null;
    savedSatang: number | null;
    refilledSatang: number | null;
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
        todayAgainstRemainingDailyAllowanceSatang: null,
        remainingDailyAllowanceSatang: null,
        savedSatang: null,
        spendableSatang: null,
        savedDeductedSatang: null,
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
        todayAgainstRemainingDailyAllowanceSatang: null,
        remainingDailyAllowanceSatang: null,
        savedSatang: null,
        spendableSatang: null,
        savedDeductedSatang: null,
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

  it('says how far under the remaining daily allowance of today today is', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('120');
    await meal('100', { splitMethod: 'HALF' });

    expect((await budgets()).mine).toMatchObject({ spentTodaySatang: 17000, todayAgainstRemainingDailyAllowanceSatang: 3000 });
  });

  it('compares today with the remaining daily allowance of today, not the daily allowance, once an earlier day went over', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('900', { date: '2026-12-01' });
    await meal('170');

    expect((await budgets()).mine).toMatchObject({
      dailyAllowanceSatang: 20000,
      remainingDailyAllowanceSatang: 16957,
      todayAgainstRemainingDailyAllowanceSatang: -43,
    });
  });

  it('says how far over the daily allowance today is', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('250');

    expect((await budgets()).mine).toMatchObject({ spentTodaySatang: 25000, todayAgainstRemainingDailyAllowanceSatang: -5000 });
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

describe('ใช้ได้วันละ', () => {
  it('is the daily allowance on the first day of the cycle', async () => {
    const { me, setBudget, budgets } = await household();
    await setBudget(me.id, '7000');
    clock.set(new Date('2026-11-27T05:00:00.000Z'));

    expect((await budgets()).mine).toMatchObject({ dailyAllowanceSatang: 25000, remainingDailyAllowanceSatang: 25000 });
  });

  it('spreads what a day went over its allowance over the days left, and saves what a day stayed under it', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '7000');
    await meal('100', { date: '2026-11-27' });
    await meal('300', { date: '2026-11-28' });
    clock.set(new Date('2026-11-29T05:00:00.000Z'));

    expect((await budgets()).mine).toMatchObject({
      spentSatang: 40000,
      remainingDailyAllowanceSatang: 24808,
      savedSatang: 15000,
      spendableSatang: 645000,
    });
  });

  it('grows back up to the daily allowance, and no further, after a day that stayed under it, and saves only what is left over', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '7000');
    await meal('300', { date: '2026-11-27' });
    clock.set(new Date('2026-11-28T05:00:00.000Z'));
    expect((await budgets()).mine).toMatchObject({ remainingDailyAllowanceSatang: 24815, savedSatang: 0 });

    await meal('100', { date: '2026-11-28' });
    clock.set(new Date('2026-11-29T05:00:00.000Z'));

    expect((await budgets()).mine).toMatchObject({ remainingDailyAllowanceSatang: 25000, savedSatang: 10000, spendableSatang: 650000 });
  });

  it('grows back only part of the way when a day stayed under it by less than what was spread', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '7000');
    await meal('300', { date: '2026-11-27' });
    await meal('240', { date: '2026-11-28' });
    clock.set(new Date('2026-11-29T05:00:00.000Z'));

    expect((await budgets()).mine).toMatchObject({ remainingDailyAllowanceSatang: 24846, savedSatang: 0, spendableSatang: 646000 });
  });

  it('saves all of what a day stayed under it while the allowance is already the daily allowance', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('50', { date: '2026-11-27' });
    clock.set(new Date('2026-11-28T05:00:00.000Z'));

    expect((await budgets()).mine).toMatchObject({ remainingDailyAllowanceSatang: 20000, savedSatang: 15000 });
  });

  it('counts a day as over when it spent more than its own lowered allowance, even under the daily allowance', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '7000');
    await meal('300', { date: '2026-11-27' });
    await meal('249', { date: '2026-11-28' });
    clock.set(new Date('2026-11-29T05:00:00.000Z'));

    expect((await budgets()).mine).toMatchObject({ remainingDailyAllowanceSatang: 24812, savedSatang: 0 });
  });

  it('is what was neither spent nor saved on the last day of the cycle', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('600', { date: '2026-11-30' });
    clock.set(new Date('2026-12-24T05:00:00.000Z'));
    await meal('40');

    expect((await budgets()).mine).toMatchObject({
      remainingDailyAllowanceSatang: 20000,
      savedSatang: 480000,
      spendableSatang: 16000,
      todayAgainstRemainingDailyAllowanceSatang: 16000,
    });
  });

  it('is nothing when the budget was already overspent before today', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '500');
    await meal('600', { date: '2026-11-30' });

    expect((await budgets()).mine).toMatchObject({ overBudget: true, remainingDailyAllowanceSatang: 0, savedSatang: 0 });
  });
});

describe('ประหยัดได้', () => {
  it('counts every day without food before today as saved in full', async () => {
    const { me, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');

    expect((await budgets()).mine).toMatchObject({ savedSatang: 100000, spendableSatang: 460000, remainingDailyAllowanceSatang: 20000 });
  });

  it('does not count today until the day is over', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('50');

    expect((await budgets()).mine).toMatchObject({ savedSatang: 100000, spendableSatang: 455000, todayAgainstRemainingDailyAllowanceSatang: 15000 });

    clock.advanceDays(1);

    expect((await budgets()).mine.savedSatang).toBe(115000);
  });

  it('counts only the member own share of a meal eaten together', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('300', { splitMethod: 'HALF', date: '2026-11-27' });
    clock.set(new Date('2026-11-28T05:00:00.000Z'));

    expect((await budgets()).mine).toMatchObject({ savedSatang: 5000, remainingDailyAllowanceSatang: 20000 });
  });

  it('works the whole cycle out again when a meal is recorded late, edited, or deleted', async () => {
    const { api, me, food, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');

    const late = await meal('300', { date: '2026-11-28' });

    expect((await budgets()).mine).toMatchObject({ savedSatang: 70000, remainingDailyAllowanceSatang: 20000 });

    const edited = await api.put(`/entries/${late.id}`, {
      type: 'EXPENSE',
      amount: '150',
      categoryId: food.id,
      mealKind: 'MAIN_MEAL',
      title: 'รายการทดสอบ',
      date: '2026-11-28',
    });
    expect(edited.status).toBe(200);

    expect((await budgets()).mine).toMatchObject({ savedSatang: 85000, remainingDailyAllowanceSatang: 20000 });

    expect((await api.delete(`/entries/${late.id}`)).status).toBe(204);

    expect((await budgets()).mine).toMatchObject({ savedSatang: 100000, remainingDailyAllowanceSatang: 20000 });
  });

  it('works the whole cycle out again with a budget changed mid-cycle', async () => {
    const { me, setBudget, setBudgetOn, budgets } = await household();
    await setBudgetOn(new Date('2026-11-28T05:00:00.000Z'), me.id, '5600');

    await setBudget(me.id, '7000');

    expect((await budgets()).mine).toMatchObject({ savedSatang: 125000, remainingDailyAllowanceSatang: 25000, spendableSatang: 575000 });
  });

  it('counts every day of a cycle that has ended', async () => {
    const { me, meal, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '3100');
    await meal('50', { date: '2026-11-20' });

    expect((await budgets('?cycle=2026-11-01')).mine).toMatchObject({ savedSatang: 305000, spendableSatang: 0 });
  });

  it('is never more than the budget less what was spent in the cycle', async () => {
    const { me, meal, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '3100');
    await meal('3050', { date: '2026-11-26' });

    expect((await budgets('?cycle=2026-11-01')).mine).toMatchObject({ savedSatang: 5000, spendableSatang: 0 });
  });

  it('is nothing in a cycle that ended over budget, however much the days before saved', async () => {
    const { me, meal, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '3100');
    await meal('3200', { date: '2026-11-26' });

    expect((await budgets('?cycle=2026-11-01')).mine).toMatchObject({ overBudget: true, savedSatang: 0, spendableSatang: -10000 });
  });

  it('is nothing yet in a cycle that has not started, leaving the whole budget to spend', async () => {
    const { me, setBudget, budgets } = await household();
    await setBudget(me.id, '3300');

    expect((await budgets('?cycle=2026-12-25')).mine).toMatchObject({ savedSatang: 0, spendableSatang: 330000 });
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
      todayAgainstRemainingDailyAllowanceSatang: null,
      remainingDailyAllowanceSatang: null,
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

describe('ใช้ได้วันละและประหยัดได้ของแต่ละวัน', () => {
  it('says for each day that ended what could be spent that day, how far under it the day stayed, what it saved, and what it gave back to a day that went over', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '7000');
    await meal('300', { date: '2026-11-27' });
    await meal('100', { date: '2026-11-28' });

    const { mine } = await budgets();

    expect(mine.dailyFood.slice(0, 3)).toEqual([
      {
        date: '2026-11-27',
        spentSatang: 30000,
        remainingDailyAllowanceSatang: 25000,
        againstRemainingDailyAllowanceSatang: -5000,
        savedSatang: 0,
        refilledSatang: 0,
      },
      {
        date: '2026-11-28',
        spentSatang: 10000,
        remainingDailyAllowanceSatang: 24815,
        againstRemainingDailyAllowanceSatang: 14815,
        savedSatang: 10000,
        refilledSatang: 5000,
      },
      {
        date: '2026-11-29',
        spentSatang: 0,
        remainingDailyAllowanceSatang: 25000,
        againstRemainingDailyAllowanceSatang: 25000,
        savedSatang: 25000,
        refilledSatang: 0,
      },
    ]);
  });

  it('gives back only part of what was spread when a day stayed under its allowance by less, and saves nothing that day', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '7000');
    await meal('300', { date: '2026-11-27' });
    await meal('240', { date: '2026-11-28' });

    const { mine } = await budgets();

    expect(mine.dailyFood[1]).toMatchObject({
      remainingDailyAllowanceSatang: 24815,
      againstRemainingDailyAllowanceSatang: 815,
      savedSatang: 0,
      refilledSatang: 1000,
    });
  });

  it('shows what today can spend and has spent, and counts nothing as saved until the day is over', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '7000');
    await meal('90');

    const { mine } = await budgets();

    expect(mine.dailyFood[5]).toEqual({
      date: '2026-12-02',
      spentSatang: 9000,
      remainingDailyAllowanceSatang: 25000,
      againstRemainingDailyAllowanceSatang: 16000,
      savedSatang: null,
      refilledSatang: null,
    });
    expect(mine.dailyFood[6]).toEqual({
      date: '2026-12-03',
      spentSatang: null,
      remainingDailyAllowanceSatang: null,
      againstRemainingDailyAllowanceSatang: null,
      savedSatang: null,
      refilledSatang: null,
    });
  });

  it('adds up, day by day, to the saved amount of the member', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '7000');
    await meal('300', { date: '2026-11-27' });
    await meal('100', { date: '2026-11-28' });
    await meal('410.25', { date: '2026-11-30' });

    const { mine } = await budgets();
    const savedDayByDay = mine.dailyFood.reduce((total, day) => total + (day.savedSatang ?? 0), 0);

    expect(mine.savedDeductedSatang).toBe(0);
    expect(mine.savedSatang).toBe(43975);
    expect(savedDayByDay).toBe(43975);
  });

  it('says how much of what the days saved was taken off, when the cycle spent too much of the budget to keep it all', async () => {
    const { me, meal, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '3100');
    await meal('3050', { date: '2026-11-26' });

    const { mine } = await budgets('?cycle=2026-11-01');
    const savedDayByDay = mine.dailyFood.reduce((total, day) => total + (day.savedSatang ?? 0), 0);

    expect(mine.dailyFood).toHaveLength(31);
    expect(mine.dailyFood[30]).toMatchObject({ date: '2026-11-26', remainingDailyAllowanceSatang: 10000, savedSatang: 0 });
    expect(savedDayByDay).toBe(300000);
    expect(mine).toMatchObject({ savedSatang: 5000, savedDeductedSatang: 295000 });
  });

  it('takes off everything the days saved in a cycle that ended over budget', async () => {
    const { me, meal, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '3100');
    await meal('3200', { date: '2026-11-26' });

    expect((await budgets('?cycle=2026-11-01')).mine).toMatchObject({ savedSatang: 0, savedDeductedSatang: 300000 });
  });

  it('counts every day of a cycle that has ended, the last day too', async () => {
    const { me, meal, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, me.id, '3100');
    await meal('50', { date: '2026-11-26' });

    const { mine } = await budgets('?cycle=2026-11-01');

    expect(mine.dailyFood[30]).toEqual({
      date: '2026-11-26',
      spentSatang: 5000,
      remainingDailyAllowanceSatang: 10000,
      againstRemainingDailyAllowanceSatang: 5000,
      savedSatang: 5000,
      refilledSatang: 0,
    });
  });

  it('has no allowance and nothing saved on any day of a cycle that has not started', async () => {
    const { me, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');

    const { mine } = await budgets('?cycle=2026-12-25');

    expect(mine.dailyFood.every((day) => day.remainingDailyAllowanceSatang === null && day.savedSatang === null)).toBe(true);
    expect(mine.savedDeductedSatang).toBe(0);
  });

  it('has only what was spent each day for a member without a budget', async () => {
    const { meal, budgets } = await household();
    await meal('80', { date: '2026-11-28' });

    const { mine } = await budgets();

    expect(mine.savedDeductedSatang).toBeNull();
    expect(mine.dailyFood[1]).toEqual({
      date: '2026-11-28',
      spentSatang: 8000,
      remainingDailyAllowanceSatang: null,
      againstRemainingDailyAllowanceSatang: null,
      savedSatang: null,
      refilledSatang: null,
    });
  });

  it('no longer answers the line of what should have been spent', async () => {
    const { me, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');

    const { mine } = await budgets();

    expect(mine).not.toHaveProperty('expectedSpentSatang');
    expect(mine).not.toHaveProperty('againstExpectedSatang');
    expect(mine.dailyFood[0]).not.toHaveProperty('expectedSoFarSatang');
    expect(mine.dailyFood[0]).not.toHaveProperty('spentSoFarSatang');
  });
});

describe('การปัดเศษของงบต่อวัน', () => {
  it('rounds half a satang a day up', async () => {
    const { me, setBudget, budgets } = await household();
    await setBudget(me.id, '100.10');

    expect((await budgets()).mine.dailyAllowanceSatang).toBe(358);
  });

  it('rounds the remaining daily allowance to the nearest satang', async () => {
    const { me, meal, setBudget, budgets } = await household();
    await setBudget(me.id, '5600');
    await meal('599.90', { date: '2026-11-30' });

    expect((await budgets()).mine.remainingDailyAllowanceSatang).toBe(19131);
  });

  it('never rounds the remaining daily allowance up past the daily allowance', async () => {
    const { me, setBudget, budgets } = await household();
    await setBudget(me.id, '1000');
    clock.set(new Date('2026-12-23T05:00:00.000Z'));

    expect((await budgets()).mine).toMatchObject({ dailyAllowanceSatang: 3571, remainingDailyAllowanceSatang: 3571 });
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
      todayAgainstRemainingDailyAllowanceSatang: null,
      remainingDailyAllowanceSatang: null,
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
    expect(mine).toMatchObject({ budgetSatang: 560000, dailyAllowanceSatang: 20000, remainingDailyAllowanceSatang: 19783 });
    expect(mine.dailyFood[0].remainingDailyAllowanceSatang).toBe(20000);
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
