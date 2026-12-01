import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { householdOfTwo } from './fixtures';
import { client, resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const TENTH_OF_MARCH_2027_IN_BANGKOK = new Date('2027-03-10T05:00:00.000Z');

const clock = new TestClock(TENTH_OF_MARCH_2027_IN_BANGKOK);
let t: TestApp;

beforeAll(async () => {
  t = await startTestApp({ clock });
});
afterAll(() => t.close());
beforeEach(async () => {
  await resetDatabase(t.db);
  clock.set(TENTH_OF_MARCH_2027_IN_BANGKOK);
});

interface CycleRow {
  cycle: { start: string; end: string; days: number; namedAfter: string };
  incomeSatang: number;
  expenseSatang: number;
  balanceSatang: number;
  savingsRateBasisPoints: number | null;
  expenseByCategory: { category: { id: string; name: string }; expenseSatang: number }[];
}

async function household() {
  const { api } = await householdOfTwo(t);
  const travel = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'เดินทาง', sortOrder: 0 } });
  const groceries = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'ของใช้ในบ้าน', sortOrder: 1 } });
  const salary = await t.db.category.create({ data: { kind: 'INCOME', name: 'เงินเดือน', sortOrder: 0 } });
  const record = async (fields: Record<string, unknown>) => {
    const reply = await api.post('/entries', { title: 'รายการทดสอบ', ...fields });
    expect(reply.status).toBe(201);
  };
  const expense = (amount: string, date: string, fields: Record<string, unknown> = {}) =>
    record({ amount, date, categoryId: travel.id, ...fields });
  const income = (amount: string, date: string) => record({ type: 'INCOME', amount, date, categoryId: salary.id });
  const year = async (query = '') => (await api.get(`/year-summary${query}`)).body;
  return { api, travel, groceries, record, expense, income, year };
}

async function recordTwoCyclesOf2027(h: Awaited<ReturnType<typeof household>>) {
  await h.expense('999', '2026-12-24');
  await h.expense('100', '2026-12-26');
  await h.income('30000', '2027-01-10');
  await h.income('20000', '2027-02-01');
  await h.expense('400', '2027-02-01', { categoryId: h.groceries.id });
  await h.expense('200', '2027-02-02', { splitMethod: 'HALF' });
  await h.record({ type: 'LOAN_OUT', amount: '5000', date: '2027-02-03' });
  await h.record({ type: 'LOAN_REPAYMENT', amount: '800', date: '2027-02-04' });
}

describe('รอบบัญชีของปี', () => {
  it('lists the twelve cycles named after the months of the year, the first reaching back into the year before', async () => {
    const { year } = await household();

    const body = await year('?year=2027');

    expect(body.year).toBe(2027);
    const cycles = (body.cycles as CycleRow[]).map((row) => row.cycle);
    expect(cycles.map((cycle) => cycle.namedAfter)).toEqual([
      '2027-01',
      '2027-02',
      '2027-03',
      '2027-04',
      '2027-05',
      '2027-06',
      '2027-07',
      '2027-08',
      '2027-09',
      '2027-10',
      '2027-11',
      '2027-12',
    ]);
    expect(cycles[0]).toEqual({ start: '2026-12-25', end: '2027-01-26', days: 33, namedAfter: '2027-01' });
    expect(cycles[11]).toMatchObject({ start: '2027-11-26', end: '2027-12-26', namedAfter: '2027-12' });
  });

  it('shows the year the current cycle is named after when no year is asked', async () => {
    const { year } = await household();

    expect((await year()).year).toBe(2027);

    clock.set(new Date('2026-12-26T05:00:00.000Z'));

    expect((await year()).year).toBe(2027);

    clock.set(new Date('2026-12-24T05:00:00.000Z'));

    expect((await year()).year).toBe(2026);

    clock.set(new Date('2026-12-24T18:00:00.000Z'));

    expect((await year()).year).toBe(2027);
  });
});

describe('ยอดของแต่ละรอบบัญชี', () => {
  it('adds up income, expenses, balance and savings rate of each cycle, putting late December in the January cycle', async () => {
    const h = await household();
    await recordTwoCyclesOf2027(h);

    const cycles = (await h.year('?year=2027')).cycles as CycleRow[];

    expect(cycles[0]).toMatchObject({
      incomeSatang: 3000000,
      expenseSatang: 10000,
      balanceSatang: 2990000,
      savingsRateBasisPoints: 9967,
    });
    expect(cycles[1]).toMatchObject({
      incomeSatang: 2000000,
      expenseSatang: 60000,
      balanceSatang: 1940000,
      savingsRateBasisPoints: 9700,
    });
    expect(cycles[2]).toMatchObject({
      incomeSatang: 0,
      expenseSatang: 0,
      balanceSatang: 0,
      savingsRateBasisPoints: null,
      expenseByCategory: [],
    });
  });

  it('puts an expense dated just before the first cycle of the year in the year before', async () => {
    const h = await household();
    await recordTwoCyclesOf2027(h);

    const cycles = (await h.year('?year=2026')).cycles as CycleRow[];

    expect(cycles[11]).toMatchObject({
      cycle: { start: '2026-11-27', end: '2026-12-24', namedAfter: '2026-12' },
      expenseSatang: 99900,
      incomeSatang: 0,
    });
    expect(cycles[10].expenseSatang).toBe(0);
  });

  it('leaves entries dated after the last cycle of the year out of the total of that year', async () => {
    const h = await household();
    await recordTwoCyclesOf2027(h);

    expect((await h.year('?year=2026')).total).toMatchObject({ incomeSatang: 0, expenseSatang: 99900 });
  });

  it('lists categories with the same expenses by name', async () => {
    const h = await household();
    await h.expense('100', '2027-02-01');
    await h.expense('100', '2027-02-01', { categoryId: h.groceries.id });

    const body = await h.year('?year=2027');

    const names = (lines: { category: { name: string } }[]) => lines.map((line) => line.category.name);
    expect(names((body.cycles as CycleRow[])[1].expenseByCategory)).toEqual(['ของใช้ในบ้าน', 'เดินทาง']);
    expect(names(body.total.expenseByCategory)).toEqual(['ของใช้ในบ้าน', 'เดินทาง']);
  });

  it('breaks the expenses of each cycle down by category, largest first', async () => {
    const h = await household();
    await recordTwoCyclesOf2027(h);

    const cycles = (await h.year('?year=2027')).cycles as CycleRow[];

    expect(cycles[0].expenseByCategory).toEqual([{ category: { id: h.travel.id, name: 'เดินทาง' }, expenseSatang: 10000 }]);
    expect(cycles[1].expenseByCategory).toEqual([
      { category: { id: h.groceries.id, name: 'ของใช้ในบ้าน' }, expenseSatang: 40000 },
      { category: { id: h.travel.id, name: 'เดินทาง' }, expenseSatang: 20000 },
    ]);
  });

  it('agrees with the dashboard of the same cycle', async () => {
    const h = await household();
    await recordTwoCyclesOf2027(h);

    const row = ((await h.year('?year=2027')).cycles as CycleRow[])[1];
    const dashboard = (await h.api.get(`/cycle-summary?cycle=${row.cycle.start}`)).body;

    expect(dashboard).toMatchObject({
      cycle: row.cycle,
      incomeSatang: row.incomeSatang,
      expenseSatang: row.expenseSatang,
      balanceSatang: row.balanceSatang,
      savingsRateBasisPoints: row.savingsRateBasisPoints,
    });
    expect(
      dashboard.expenseByCategory.map((line: { category: { id: string }; expenseSatang: number }) => [
        line.category.id,
        line.expenseSatang,
      ]),
    ).toEqual(row.expenseByCategory.map((line) => [line.category.id, line.expenseSatang]));
  });
});

describe('ยอดรวมทั้งปี', () => {
  it('adds up every cycle of the year, by total and by category', async () => {
    const h = await household();
    await recordTwoCyclesOf2027(h);

    expect((await h.year('?year=2027')).total).toEqual({
      incomeSatang: 5000000,
      expenseSatang: 70000,
      balanceSatang: 4930000,
      savingsRateBasisPoints: 9860,
      expenseByCategory: [
        { category: { id: h.groceries.id, name: 'ของใช้ในบ้าน' }, expenseSatang: 40000 },
        { category: { id: h.travel.id, name: 'เดินทาง' }, expenseSatang: 30000 },
      ],
    });
  });

  it('is all zeroes with no savings rate for a year with no entries', async () => {
    const { year } = await household();

    expect((await year('?year=2030')).total).toEqual({
      incomeSatang: 0,
      expenseSatang: 0,
      balanceSatang: 0,
      savingsRateBasisPoints: null,
      expenseByCategory: [],
    });
  });
});

describe('คำขอที่ไม่ถูกต้อง', () => {
  it.each(['abc', '1999', '2101', '20270', '2027.5', ''])('refuses %j as a year', async (asked) => {
    const { api } = await household();

    const reply = await api.get(`/year-summary?year=${asked}`);

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_YEAR', message: 'ปีไม่ถูกต้อง' });
  });

  it('is closed to visitors without a session', async () => {
    const reply = await client(t.baseUrl).get('/year-summary?year=2027');

    expect(reply.status).toBe(401);
  });
});
