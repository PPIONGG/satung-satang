import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FOOD_AND_DRINKS_KEY } from '../src/categories/default-categories';
import { seedDefaultCategories } from '../src/categories/seed-default-categories';
import { householdOfTwo } from './fixtures';
import { client, resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const SECOND_OF_DECEMBER_IN_BANGKOK = new Date('2026-12-02T05:00:00.000Z');
const DAYS_FROM_27_NOV_TO_2_DEC = 6;

const clock = new TestClock(SECOND_OF_DECEMBER_IN_BANGKOK);
let t: TestApp;

beforeAll(async () => {
  t = await startTestApp({ clock });
});
afterAll(() => t.close());
beforeEach(async () => {
  await resetDatabase(t.db);
  clock.set(SECOND_OF_DECEMBER_IN_BANGKOK);
});

async function household() {
  const { api } = await householdOfTwo(t);
  const travel = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'เดินทาง', sortOrder: 0 } });
  const salary = await t.db.category.create({ data: { kind: 'INCOME', name: 'เงินเดือน', sortOrder: 0 } });
  const record = async (fields: Record<string, unknown>) => {
    const reply = await api.post('/entries', { title: 'รายการทดสอบ', ...fields });
    expect(reply.status).toBe(201);
  };
  const expense = (amount: string, fields: Record<string, unknown> = {}) =>
    record({ amount, categoryId: travel.id, ...fields });
  const income = (amount: string, fields: Record<string, unknown> = {}) =>
    record({ type: 'INCOME', amount, categoryId: salary.id, ...fields });
  const loanOut = (amount: string, fields: Record<string, unknown> = {}) => record({ type: 'LOAN_OUT', amount, ...fields });
  const loanRepayment = (amount: string, fields: Record<string, unknown> = {}) =>
    record({ type: 'LOAN_REPAYMENT', amount, ...fields });
  const summary = async (query = '') => (await api.get(`/cycle-summary${query}`)).body;
  return { api, expense, income, loanOut, loanRepayment, summary };
}

describe('ยอดหลักของรอบบัญชีปัจจุบัน', () => {
  it('answers the current cycle with its dates and neighbours', async () => {
    const { api } = await household();

    const reply = await api.get('/cycle-summary');

    expect(reply.status).toBe(200);
    expect(reply.body.cycle).toEqual({
      start: '2026-11-27',
      end: '2026-12-24',
      days: 28,
      namedAfter: '2026-12',
      previousStart: '2026-10-27',
      nextStart: '2026-12-25',
    });
  });

  it('adds up income and expenses dated in the cycle, and the balance and savings rate that follow', async () => {
    const { income, expense, summary } = await household();
    await income('32000', { date: '2026-11-27' });
    await income('8000');
    await expense('9000.50', { splitMethod: 'HALF' });
    await expense('999.50', { date: '2026-11-30' });
    await expense('80', { date: '2026-11-26' });
    await income('700', { date: '2026-11-26' });

    expect(await summary()).toMatchObject({
      incomeSatang: 4000000,
      expenseSatang: 1000000,
      balanceSatang: 3000000,
      savingsRateBasisPoints: 7500,
      entryCount: 4,
    });
  });

  it('leaves loans out and loan repayments out of every total above, and reports each on its own', async () => {
    const { income, expense, loanOut, loanRepayment, summary } = await household();
    await income('1000');
    await expense('400');
    await loanOut('1500');
    await loanOut('250.25', { date: '2026-11-28' });
    await loanRepayment('500');
    await loanOut('90', { date: '2026-11-26' });

    expect(await summary()).toMatchObject({
      incomeSatang: 100000,
      expenseSatang: 40000,
      balanceSatang: 60000,
      savingsRateBasisPoints: 6000,
      entryCount: 5,
      loanOutSatang: 175025,
      loanRepaymentSatang: 50000,
    });
  });

  it('answers zeroes, and no savings rate, for a cycle with no entries', async () => {
    const { summary } = await household();

    expect(await summary()).toMatchObject({
      incomeSatang: 0,
      expenseSatang: 0,
      balanceSatang: 0,
      savingsRateBasisPoints: null,
      averageDailyExpenseSatang: 0,
      entryCount: 0,
      loanOutSatang: 0,
      loanRepaymentSatang: 0,
    });
  });
});

describe('ยอดรวมก้อนใหญ่', () => {
  it('adds up three expenses of the largest amount an entry can hold', async () => {
    const { expense, income, summary } = await household();
    await expense('9999999.99');
    await expense('9999999.99');
    await expense('9999999.99');
    await income('9999999.99');

    expect(await summary()).toMatchObject({
      incomeSatang: 999999999,
      expenseSatang: 2999999997,
      balanceSatang: -1999999998,
      savingsRateBasisPoints: -20000,
    });
  });
});

describe('อัตราการออม', () => {
  it('has no savings rate when there is no income, even with expenses', async () => {
    const { expense, summary } = await household();
    await expense('400');

    expect(await summary()).toMatchObject({ balanceSatang: -40000, savingsRateBasisPoints: null });
  });

  it('rounds two thirds to 66.67 percent', async () => {
    const { income, expense, summary } = await household();
    await income('3');
    await expense('1');

    expect((await summary()).savingsRateBasisPoints).toBe(6667);
  });

  it('rounds minus two thirds to minus 66.67 percent', async () => {
    const { income, expense, summary } = await household();
    await income('3');
    await expense('5');

    expect((await summary()).savingsRateBasisPoints).toBe(-6667);
  });

  it('is negative when the household spent more than it earned', async () => {
    const { income, expense, summary } = await household();
    await income('100');
    await expense('150');

    expect(await summary()).toMatchObject({ balanceSatang: -5000, savingsRateBasisPoints: -5000 });
  });
});

describe('รายจ่ายเฉลี่ยต่อวัน', () => {
  it('divides the expenses of the current cycle by the days so far, today included', async () => {
    const { expense, summary } = await household();
    await expense('10000');

    expect(await summary()).toMatchObject({
      daysCounted: DAYS_FROM_27_NOV_TO_2_DEC,
      averageDailyExpenseSatang: 166667,
    });
  });

  it('rounds half a satang a day up to one satang', async () => {
    const { expense, summary } = await household();
    await expense('0.03');

    expect(await summary()).toMatchObject({ daysCounted: DAYS_FROM_27_NOV_TO_2_DEC, averageDailyExpenseSatang: 1 });
  });

  it('counts one day on the first day of the cycle, even just after midnight in Thailand', async () => {
    const { expense, summary } = await household();
    clock.set(new Date('2026-12-24T17:30:00.000Z'));
    await expense('120');

    expect(await summary()).toMatchObject({
      cycle: { start: '2026-12-25' },
      daysCounted: 1,
      averageDailyExpenseSatang: 12000,
    });
  });

  it('divides the expenses of a cycle that has ended by every day of that cycle', async () => {
    const { expense, summary } = await household();
    await expense('80', { date: '2026-11-26' });

    expect(await summary('?cycle=2026-11-01')).toMatchObject({
      cycle: { start: '2026-10-27', end: '2026-11-26', days: 31 },
      expenseSatang: 8000,
      daysCounted: 31,
      averageDailyExpenseSatang: 258,
    });
  });

  it('has no average for a cycle that has not started', async () => {
    const { summary } = await household();

    expect(await summary('?cycle=2026-12-25')).toMatchObject({
      cycle: { start: '2026-12-25', end: '2027-01-26' },
      daysCounted: 0,
      averageDailyExpenseSatang: null,
    });
  });
});

describe('วันนี้', () => {
  it('names today by the Thai calendar when today is in the cycle, even just after midnight in Thailand', async () => {
    const { summary } = await household();
    clock.set(new Date('2026-12-02T17:30:00.000Z'));

    expect((await summary()).today).toBe('2026-12-03');
  });

  it('has no today for a cycle that has ended or has not started', async () => {
    const { summary } = await household();

    expect((await summary('?cycle=2026-11-01')).today).toBeNull();
    expect((await summary('?cycle=2026-12-25')).today).toBeNull();
  });
});

describe('จำนวนรายการแยกตามประเภท', () => {
  it('counts the entries of each type in the cycle, and zero for a type with none', async () => {
    const { income, expense, loanOut, summary } = await household();
    await income('32000', { date: '2026-11-27' });
    await expense('300', { splitMethod: 'HALF' });
    await expense('45.50');
    await expense('80', { date: '2026-11-26' });
    await loanOut('1000');

    expect((await summary()).entryCountByType).toEqual({ INCOME: 1, EXPENSE: 2, LOAN_OUT: 1, LOAN_REPAYMENT: 0 });
  });
});

describe('รายจ่ายรายวัน', () => {
  it('lists every day of the cycle, with nothing yet for the days still to come', async () => {
    const { summary } = await household();

    const days = (await summary()).dailyExpenses;

    expect(days).toHaveLength(28);
    expect(days[0]).toMatchObject({ date: '2026-11-27', expenseSatang: 0 });
    expect(days[DAYS_FROM_27_NOV_TO_2_DEC - 1]).toMatchObject({ date: '2026-12-02', expenseSatang: 0 });
    expect(days[DAYS_FROM_27_NOV_TO_2_DEC]).toMatchObject({ date: '2026-12-03', expenseSatang: null });
    expect(days[27]).toMatchObject({ date: '2026-12-24', expenseSatang: null });
  });

  it('puts an expense recorded just after midnight in Thailand on the new Thai day', async () => {
    const { expense, summary } = await household();
    clock.set(new Date('2026-12-01T17:30:00.000Z'));
    await expense('120');

    const days = (await summary()).dailyExpenses;

    expect(days.find((day: { date: string }) => day.date === '2026-12-02').expenseSatang).toBe(12000);
    expect(days.find((day: { date: string }) => day.date === '2026-12-01').expenseSatang).toBe(0);
  });

  it('counts a shared expense once at its full amount, and leaves loans and repayments out', async () => {
    const { expense, loanOut, loanRepayment, summary } = await household();
    await expense('300', { date: '2026-11-28', splitMethod: 'HALF' });
    await expense('45.50', { date: '2026-11-28' });
    await loanOut('1000', { date: '2026-11-28' });
    await loanRepayment('200', { date: '2026-11-28' });

    const days = (await summary()).dailyExpenses;

    expect(days[1]).toMatchObject({ date: '2026-11-28', expenseSatang: 34550 });
  });

  it('adds up to the expenses of the cycle', async () => {
    const { expense, income, summary } = await household();
    await expense('9500', { date: '2026-11-27', splitMethod: 'HALF' });
    await expense('180.25', { date: '2026-11-30' });
    await expense('99.75', { date: '2026-12-02' });
    await expense('80', { date: '2026-11-26' });
    await income('32000', { date: '2026-11-27' });

    const result = await summary();
    const sum = result.dailyExpenses.reduce(
      (total: number, day: { expenseSatang: number | null }) => total + (day.expenseSatang ?? 0),
      0,
    );

    expect(result.expenseSatang).toBe(978000);
    expect(sum).toBe(978000);
  });

  it('says how far each day so far went over the daily average, and nothing for days still to come', async () => {
    const { expense, summary } = await household();
    await expense('600', { date: '2026-11-27' });
    await expense('100', { date: '2026-11-28' });

    const result = await summary();

    expect(result.averageDailyExpenseSatang).toBe(11667);
    expect(result.dailyExpenses.slice(0, 3)).toEqual([
      { date: '2026-11-27', expenseSatang: 60000, overAverageSatang: 48333 },
      { date: '2026-11-28', expenseSatang: 10000, overAverageSatang: 0 },
      { date: '2026-11-29', expenseSatang: 0, overAverageSatang: 0 },
    ]);
    expect(result.dailyExpenses[DAYS_FROM_27_NOV_TO_2_DEC]).toEqual({
      date: '2026-12-03',
      expenseSatang: null,
      overAverageSatang: null,
    });
  });

  it('has an amount for every day of a cycle that has ended', async () => {
    const { expense, summary } = await household();
    await expense('80', { date: '2026-11-26' });

    const days = (await summary('?cycle=2026-11-01')).dailyExpenses;

    expect(days).toHaveLength(31);
    expect(days.every((day: { expenseSatang: number | null }) => day.expenseSatang !== null)).toBe(true);
    expect(days[30]).toMatchObject({ date: '2026-11-26', expenseSatang: 8000 });
  });
});

describe('คำขอที่ไม่ถูกต้อง', () => {
  it.each(['2026-02-30', 'december', ''])('refuses %j as the date of a cycle', async (cycle) => {
    const { api } = await household();

    const reply = await api.get(`/cycle-summary?cycle=${cycle}`);

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_DATE', message: 'วันที่ไม่ถูกต้อง' });
  });

  it('is closed to visitors without a session', async () => {
    const reply = await client(t.baseUrl).get('/cycle-summary');

    expect(reply.status).toBe(401);
  });
});

describe('หมวดที่เกินงบของรอบบัญชี', () => {
  const TENTH_OF_NOVEMBER_IN_BANGKOK = new Date('2026-11-10T05:00:00.000Z');

  async function withBudgets() {
    const { api, me, partner } = await householdOfTwo(t);
    const travel = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'เดินทาง', sortOrder: 2 } });
    const shopping = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'ช้อปปิ้ง', sortOrder: 1 } });
    const gifts = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'ของขวัญ', sortOrder: 3 } });
    const record = async (fields: Record<string, unknown>) => {
      const reply = await api.post('/entries', { title: 'รายการทดสอบ', ...fields });
      expect(reply.status).toBe(201);
    };
    const setBudget = async (categoryId: string, body: Record<string, unknown>) => {
      expect((await api.put(`/budgets/${categoryId}`, body)).status).toBe(200);
    };
    const overBudget = async (query = '') => (await api.get(`/cycle-summary${query}`)).body.overBudgetCategories;
    return { me, partner, travel, shopping, gifts, record, setBudget, overBudget };
  }

  it('lists the categories over budget in the order the categories are set, with how far over they are', async () => {
    const { me, partner, travel, shopping, gifts, record, setBudget, overBudget } = await withBudgets();
    await setBudget(travel.id, { members: [{ memberId: me.id, amount: '500' }, { memberId: partner.id, amount: '300' }] });
    await setBudget(shopping.id, { scope: 'HOUSEHOLD', amount: '1000' });
    await setBudget(gifts.id, { members: [{ memberId: me.id, amount: '800' }] });
    await record({ amount: '620', categoryId: travel.id });
    await record({ amount: '1240', categoryId: shopping.id, splitMethod: 'HALF' });
    await record({ amount: '800', categoryId: gifts.id });

    expect(await overBudget()).toEqual([
      { category: { id: shopping.id, name: 'ช้อปปิ้ง' }, overBudgetSatang: 24000 },
      { category: { id: travel.id, name: 'เดินทาง' }, overBudgetSatang: 12000 },
    ]);
  });

  it('counts a personal budget over once either member is over, adding up how far over each one is', async () => {
    const { me, partner, travel, record, setBudget, overBudget } = await withBudgets();
    await setBudget(travel.id, { members: [{ memberId: me.id, amount: '500' }, { memberId: partner.id, amount: '300' }] });
    await record({ amount: '400', categoryId: travel.id, soloMemberId: partner.id });

    expect(await overBudget()).toEqual([{ category: { id: travel.id, name: 'เดินทาง' }, overBudgetSatang: 10000 }]);

    await record({ amount: '650', categoryId: travel.id });

    expect(await overBudget()).toEqual([{ category: { id: travel.id, name: 'เดินทาง' }, overBudgetSatang: 25000 }]);
  });

  it('lists nothing when no category is over budget', async () => {
    const { me, travel, record, setBudget, overBudget } = await withBudgets();
    expect(await overBudget()).toEqual([]);

    await setBudget(travel.id, { members: [{ memberId: me.id, amount: '500' }] });
    await record({ amount: '500', categoryId: travel.id });

    expect(await overBudget()).toEqual([]);
  });

  it('leaves out food and drinks, whose card on the home screen already says it is over', async () => {
    const { me, travel, record, setBudget, overBudget } = await withBudgets();
    await seedDefaultCategories(t.db);
    const food = await t.db.category.findUniqueOrThrow({ where: { key: FOOD_AND_DRINKS_KEY } });
    await setBudget(food.id, { members: [{ memberId: me.id, amount: '100' }] });
    await setBudget(travel.id, { members: [{ memberId: me.id, amount: '100' }] });
    await record({ amount: '150', categoryId: food.id, mealKind: 'MAIN_MEAL' });
    await record({ amount: '150', categoryId: travel.id });

    expect(await overBudget()).toEqual([{ category: { id: travel.id, name: 'เดินทาง' }, overBudgetSatang: 5000 }]);
  });

  it('judges an earlier cycle by the budget it had then', async () => {
    const { me, travel, record, setBudget, overBudget } = await withBudgets();
    clock.set(TENTH_OF_NOVEMBER_IN_BANGKOK);
    await setBudget(travel.id, { members: [{ memberId: me.id, amount: '500' }] });
    await record({ amount: '600', categoryId: travel.id });
    clock.set(SECOND_OF_DECEMBER_IN_BANGKOK);
    await setBudget(travel.id, { members: [{ memberId: me.id, amount: '2000' }] });
    await record({ amount: '600', categoryId: travel.id });

    expect(await overBudget('?cycle=2026-11-10')).toEqual([{ category: { id: travel.id, name: 'เดินทาง' }, overBudgetSatang: 10000 }]);
    expect(await overBudget()).toEqual([]);
  });
});
