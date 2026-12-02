import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { householdOfTwo, loggedInAs, MEMBER, PARTNER } from './fixtures';
import { resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const SECOND_OF_DECEMBER_IN_BANGKOK = new Date('2026-12-02T05:00:00.000Z');
const IN_PREVIOUS_CYCLE = '2026-11-10';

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
  const { api, me, partner } = await householdOfTwo(t);
  const travel = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'เดินทาง', sortOrder: 0 } });
  const groceries = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'ของใช้ในบ้าน', sortOrder: 1 } });
  const salary = await t.db.category.create({ data: { kind: 'INCOME', name: 'เงินเดือน', sortOrder: 0 } });
  const record = async (fields: Record<string, unknown>) => {
    const reply = await api.post('/entries', { title: 'รายการทดสอบ', ...fields });
    expect(reply.status).toBe(201);
    return reply.body.entry as { id: string };
  };
  const expense = (amount: string, fields: Record<string, unknown> = {}) =>
    record({ amount, categoryId: travel.id, ...fields });
  const income = (amount: string, fields: Record<string, unknown> = {}) =>
    record({ type: 'INCOME', amount, categoryId: salary.id, ...fields });
  const summary = async (query = '') => (await api.get(`/cycle-summary${query}`)).body;
  return { me, partner, travel, groceries, record, expense, income, summary };
}

describe('เทียบกับรอบบัญชีก่อนหน้า', () => {
  it('says how much income and expenses rose since the previous cycle', async () => {
    const { income, expense, summary } = await household();
    await income('20000', { date: IN_PREVIOUS_CYCLE });
    await expense('800', { date: IN_PREVIOUS_CYCLE });
    await income('25000');
    await expense('1000');

    expect((await summary()).comparedWithPrevious).toEqual({
      income: { previousSatang: 2000000, changeSatang: 500000, changeBasisPoints: 2500 },
      expense: { previousSatang: 80000, changeSatang: 20000, changeBasisPoints: 2500 },
    });
  });

  it('says how much they fell', async () => {
    const { income, expense, summary } = await household();
    await income('30000', { date: IN_PREVIOUS_CYCLE });
    await expense('2000', { date: IN_PREVIOUS_CYCLE });
    await income('20000');
    await expense('1000');

    expect((await summary()).comparedWithPrevious).toEqual({
      income: { previousSatang: 3000000, changeSatang: -1000000, changeBasisPoints: -3333 },
      expense: { previousSatang: 200000, changeSatang: -100000, changeBasisPoints: -5000 },
    });
  });

  it('has nothing to compare with when the previous cycle has no entries', async () => {
    const { income, expense, summary } = await household();
    await income('25000');
    await expense('1000');

    expect((await summary()).comparedWithPrevious).toBeNull();
  });

  it('does not treat loans in the previous cycle as something to compare with', async () => {
    const { record, expense, summary } = await household();
    await record({ type: 'LOAN_OUT', amount: '500', date: IN_PREVIOUS_CYCLE });
    await record({ type: 'LOAN_REPAYMENT', amount: '500', date: IN_PREVIOUS_CYCLE });
    await expense('1000');

    expect((await summary()).comparedWithPrevious).toBeNull();
  });

  it('gives the change in baht but no percentage for a total that was zero in the previous cycle', async () => {
    const { income, expense, summary } = await household();
    await expense('800', { date: IN_PREVIOUS_CYCLE });
    await income('25000');
    await expense('800');

    expect((await summary()).comparedWithPrevious).toEqual({
      income: { previousSatang: 0, changeSatang: 2500000, changeBasisPoints: null },
      expense: { previousSatang: 80000, changeSatang: 0, changeBasisPoints: 0 },
    });
  });

  it('compares the asked cycle with the one before it', async () => {
    const { expense, summary } = await household();
    await expense('300', { date: '2026-10-20' });
    await expense('450', { date: IN_PREVIOUS_CYCLE });

    expect((await summary(`?cycle=${IN_PREVIOUS_CYCLE}`)).comparedWithPrevious.expense).toEqual({
      previousSatang: 30000,
      changeSatang: 15000,
      changeBasisPoints: 5000,
    });
  });
});

describe('ยอดรายคน', () => {
  it('adds up what each member spent from their shares, with their part of the household expenses', async () => {
    const { me, partner, groceries, expense, record, summary } = await household();
    await record({ type: 'LOAN_OUT', amount: '4000' });
    await record({ type: 'LOAN_REPAYMENT', amount: '700' });
    await expense('300', { splitMethod: 'HALF' });
    await expense('600', { categoryId: groceries.id });
    await expense('100', { soloMemberId: partner.id });
    await expense('999', { date: IN_PREVIOUS_CYCLE, soloMemberId: partner.id });

    const body = await summary();

    expect(body.expenseSatang).toBe(100000);
    expect(body.expenseByMember).toEqual([
      { member: { id: me.id, displayName: MEMBER.displayName, slot: 1 }, expenseSatang: 75000, partOfExpensesBasisPoints: 7500 },
      {
        member: { id: partner.id, displayName: PARTNER.displayName, slot: 2 },
        expenseSatang: 25000,
        partOfExpensesBasisPoints: 2500,
      },
    ]);
  });

  it('lists every member with nothing spent, and no part, when the cycle has no expenses', async () => {
    const { me, partner, income, summary } = await household();
    await income('25000');

    expect((await summary()).expenseByMember).toEqual([
      { member: { id: me.id, displayName: MEMBER.displayName, slot: 1 }, expenseSatang: 0, partOfExpensesBasisPoints: null },
      { member: { id: partner.id, displayName: PARTNER.displayName, slot: 2 }, expenseSatang: 0, partOfExpensesBasisPoints: null },
    ]);
  });

  it('lists the member who is logged in first, and keeps the slot of each member', async () => {
    const { me, partner, expense } = await household();
    await expense('100');
    const partnerApi = await loggedInAs(t, PARTNER);

    const body = (await partnerApi.get('/cycle-summary')).body;

    expect(body.expenseByMember).toEqual([
      { member: { id: partner.id, displayName: PARTNER.displayName, slot: 2 }, expenseSatang: 0, partOfExpensesBasisPoints: 0 },
      { member: { id: me.id, displayName: MEMBER.displayName, slot: 1 }, expenseSatang: 10000, partOfExpensesBasisPoints: 10000 },
    ]);
  });

  it('keeps the odd satang of a halved expense in the totals, so the members add up to the household', async () => {
    const { expense, summary } = await household();
    await expense('0.03', { splitMethod: 'HALF' });
    await expense('100.01', { splitMethod: 'HALF' });

    const body = await summary();

    expect(body.expenseByMember.map((row: { expenseSatang: number }) => row.expenseSatang)).toEqual([5003, 5001]);
    expect(body.expenseSatang).toBe(10004);
  });
});

describe('รายจ่ายแยกตามหมวด', () => {
  it('lists the expense categories of the cycle from the largest, each with its part of the expenses', async () => {
    const { travel, groceries, income, expense, record, summary } = await household();
    await expense('300', { splitMethod: 'HALF' });
    await expense('100');
    await expense('600', { categoryId: groceries.id });
    await expense('5000', { categoryId: groceries.id, date: IN_PREVIOUS_CYCLE });
    await income('25000');
    await record({ type: 'LOAN_OUT', amount: '9000' });

    expect((await summary()).expenseByCategory).toEqual([
      { category: { id: groceries.id, name: 'ของใช้ในบ้าน' }, expenseSatang: 60000, partOfExpensesBasisPoints: 6000 },
      { category: { id: travel.id, name: 'เดินทาง' }, expenseSatang: 40000, partOfExpensesBasisPoints: 4000 },
    ]);
  });

  it('lists no categories for a cycle with no expenses', async () => {
    const { income, summary } = await household();
    await income('25000');

    expect((await summary()).expenseByCategory).toEqual([]);
  });

  it('still names a category that was hidden after it was used', async () => {
    const { travel, expense, summary } = await household();
    await expense('100');
    await t.db.category.update({ where: { id: travel.id }, data: { hidden: true } });

    expect((await summary()).expenseByCategory).toEqual([
      { category: { id: travel.id, name: 'เดินทาง' }, expenseSatang: 10000, partOfExpensesBasisPoints: 10000 },
    ]);
  });
});

describe('รายจ่ายสูงสุดห้าอันดับ', () => {
  it('lists the five largest expenses of the cycle by total amount, largest first', async () => {
    const { travel, expense, income, record, summary } = await household();
    await expense('30', { title: 'สามสิบ' });
    await expense('60', { title: 'หกสิบ', splitMethod: 'HALF', date: '2026-11-28' });
    await expense('10', { title: 'สิบ' });
    await expense('50', { title: 'ห้าสิบ' });
    await expense('20', { title: 'ยี่สิบ' });
    await expense('40', { title: 'สี่สิบ' });
    await expense('9000', { title: 'รอบก่อน', date: IN_PREVIOUS_CYCLE });
    await income('25000', { title: 'เงินเดือน' });
    await record({ type: 'LOAN_OUT', amount: '8000', title: 'เพื่อนยืม' });

    const top = (await summary()).largestExpenses as { title: string; totalSatang: number }[];

    expect(top.map((entry) => [entry.title, entry.totalSatang])).toEqual([
      ['หกสิบ', 6000],
      ['ห้าสิบ', 5000],
      ['สี่สิบ', 4000],
      ['สามสิบ', 3000],
      ['ยี่สิบ', 2000],
    ]);
    expect(top[0]).toMatchObject({ date: '2026-11-28', category: { id: travel.id, name: 'เดินทาง' } });
  });

  it('lists fewer than five when the cycle has fewer expenses', async () => {
    const { expense, summary } = await household();
    await expense('45', { title: 'ค่ารถเมล์' });

    const top = (await summary()).largestExpenses as { id: string; title: string }[];

    expect(top.map((entry) => entry.title)).toEqual(['ค่ารถเมล์']);
    expect(top[0].id).toEqual(expect.any(String));
  });
});

describe('ยอดเท่ากัน', () => {
  it('compares with a previous cycle that had income but no expenses', async () => {
    const { income, expense, summary } = await household();
    await income('20000', { date: IN_PREVIOUS_CYCLE });
    await income('20000');
    await expense('500');

    expect((await summary()).comparedWithPrevious).toEqual({
      income: { previousSatang: 2000000, changeSatang: 0, changeBasisPoints: 0 },
      expense: { previousSatang: 0, changeSatang: 50000, changeBasisPoints: null },
    });
  });

  it('lists categories with the same expenses by name', async () => {
    const { groceries, expense, summary } = await household();
    await t.db.category.create({ data: { kind: 'EXPENSE', name: 'กีฬา', sortOrder: 7 } }).then((sport) =>
      expense('100', { categoryId: sport.id }),
    );
    await expense('100');
    await expense('100', { categoryId: groceries.id });

    const names = ((await summary()).expenseByCategory as { category: { name: string } }[]).map(
      (row) => row.category.name,
    );

    expect(names).toEqual(['กีฬา', 'ของใช้ในบ้าน', 'เดินทาง']);
  });

  it('breaks a tie among the largest expenses by the later date, then by the later recording', async () => {
    const { expense, summary } = await household();
    await expense('50', { title: 'วันที่ 27', date: '2026-11-27' });
    await expense('50', { title: 'วันที่ 28', date: '2026-11-28' });
    await expense('50', { title: 'วันที่ 29', date: '2026-11-29' });
    await expense('50', { title: 'วันที่ 30', date: '2026-11-30' });
    await expense('50', { title: 'วันนี้ ลงก่อน' });
    clock.advanceDays(0.01);
    await expense('50', { title: 'วันนี้ ลงทีหลัง' });

    const titles = ((await summary()).largestExpenses as { title: string }[]).map((entry) => entry.title);

    expect(titles).toEqual(['วันนี้ ลงทีหลัง', 'วันนี้ ลงก่อน', 'วันที่ 30', 'วันที่ 29', 'วันที่ 28']);
  });
});
