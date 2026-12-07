import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { householdOfTwo, MEMBER, PARTNER } from './fixtures';
import { resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const ADDED_AT = new Date('2026-12-07T05:00:00.000Z');
const A_MINUTE_LATER = new Date('2026-12-07T05:01:00.000Z');
const OUTSIDE_THE_HOUSEHOLD = '11111111-1111-4111-8111-111111111111';

const clock = new TestClock(ADDED_AT);

let t: TestApp;

beforeAll(async () => {
  t = await startTestApp({ clock });
});
afterAll(() => t.close());
beforeEach(async () => {
  await resetDatabase(t.db);
  clock.set(ADDED_AT);
});

async function household() {
  const { api, me, partner } = await householdOfTwo(t);
  const housing = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'ที่พัก', sortOrder: 0 } });
  const salary = await t.db.category.create({ data: { kind: 'INCOME', name: 'เงินเดือน', sortOrder: 0 } });
  const bonus = await t.db.category.create({ data: { kind: 'INCOME', name: 'โบนัส', sortOrder: 1 } });
  const addIncome = (fields: Record<string, unknown> = {}) =>
    api.post('/recurring-entries', { type: 'INCOME', title: 'เงินเดือนสมมุติ', amount: '30000', categoryId: salary.id, ownerId: me.id, ...fields });
  const addedIncome = async (fields: Record<string, unknown> = {}) => {
    const reply = await addIncome(fields);
    expect(reply.status).toBe(201);
    return reply.body.recurringEntry as { id: string };
  };
  const addedExpense = async (fields: Record<string, unknown> = {}) => {
    const reply = await api.post('/recurring-entries', { title: 'ค่าคอนโดสมมุติ', amount: '12000', categoryId: housing.id, ...fields });
    expect(reply.status).toBe(201);
    return reply.body.recurringEntry as { id: string };
  };
  const fixedCosts = async () => (await api.get('/fixed-costs')).body;
  return { api, me, partner, housing, salary, bonus, addIncome, addedIncome, addedExpense, fixedCosts };
}

const mine = (me: { id: string }) => ({ id: me.id, displayName: MEMBER.displayName, slot: 1 });
const theirs = (partner: { id: string }) => ({ id: partner.id, displayName: PARTNER.displayName, slot: 2 });

describe('สร้างรายการประจำแบบรายรับ', () => {
  it('answers with the recurring entry and the member it belongs to, with no split method and no shares', async () => {
    const { partner, salary, addIncome } = await household();

    const reply = await addIncome({ title: '  เงินเดือนสมมุติ  ', amount: '30000.50', ownerId: partner.id, dueDay: 25 });

    expect(reply.status).toBe(201);
    expect(reply.body.recurringEntry).toEqual({
      id: expect.any(String),
      title: 'เงินเดือนสมมุติ',
      totalSatang: 3000050,
      category: { id: salary.id, name: 'เงินเดือน' },
      frequency: 'EVERY_CYCLE',
      dueDay: 25,
      dueMonth: null,
      stopped: false,
      owner: { id: partner.id, displayName: PARTNER.displayName },
    });
  });

  it.each([
    ['an expense category', (h: Awaited<ReturnType<typeof household>>) => ({ categoryId: h.housing.id }), 'CATEGORY_NOT_INCOME'],
    ['no owner', () => ({ ownerId: undefined }), 'OWNER_REQUIRED'],
    ['an owner outside the household', () => ({ ownerId: OUTSIDE_THE_HOUSEHOLD }), 'MEMBER_NOT_FOUND'],
    ['an owner of null', () => ({ ownerId: null }), 'OWNER_REQUIRED'],
    ['an owner that is a number', () => ({ ownerId: 42 }), 'MEMBER_NOT_FOUND'],
    ['an owner that is text but not an id', () => ({ ownerId: 'สมาชิกคนแรก' }), 'MEMBER_NOT_FOUND'],
    ['a split method', () => ({ splitMethod: 'HALF' }), 'SPLIT_NOT_ALLOWED'],
    ['a member to carry it alone', (h: Awaited<ReturnType<typeof household>>) => ({ soloMemberId: h.me.id }), 'SPLIT_NOT_ALLOWED'],
    ['shares', () => ({ shares: [] }), 'SPLIT_NOT_ALLOWED'],
    ['an amount of zero', () => ({ amount: '0' }), 'AMOUNT_NOT_POSITIVE'],
    ['no title', () => ({ title: ' ' }), 'TITLE_REQUIRED'],
    ['a type that does not exist', () => ({ type: 'LOAN_OUT' }), 'INVALID_RECURRING_ENTRY_TYPE'],
  ])('refuses %s and stores nothing', async (_case, fieldsOf, code) => {
    const h = await household();

    const reply = await h.addIncome(fieldsOf(h));

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe(code);
    const plan = await h.fixedCosts();
    expect(plan.recurringIncomes).toEqual([]);
    expect(plan.recurringEntries).toEqual([]);
  });

  it('refuses an owner on a recurring expense, whose members are told by its shares', async () => {
    const { api, me, housing, fixedCosts } = await household();

    const sentAsExpense = await api.post('/recurring-entries', { type: 'EXPENSE', title: 'ค่าคอนโดสมมุติ', amount: '12000', categoryId: housing.id, ownerId: me.id });
    const sentWithoutType = await api.post('/recurring-entries', { title: 'ค่าคอนโดสมมุติ', amount: '12000', categoryId: housing.id, ownerId: me.id });

    expect(sentAsExpense.status).toBe(400);
    expect(sentAsExpense.body.code).toBe('OWNER_NOT_ALLOWED');
    expect(sentWithoutType.body.code).toBe('OWNER_NOT_ALLOWED');
    expect((await fixedCosts()).recurringEntries).toEqual([]);
  });
});

describe('เหลือตามแผน', () => {
  it('is each member’s recurring income less that member’s fixed costs, and lists recurring incomes apart from expenses', async () => {
    const { me, partner, salary, addedIncome, addedExpense, fixedCosts } = await household();
    const myPay = await addedIncome({ amount: '30000' });
    clock.set(A_MINUTE_LATER);
    const theirPay = await addedIncome({ title: 'เงินเดือนของอีกคน', amount: '20000', ownerId: partner.id });
    const condo = await addedExpense({ amount: '12000', splitMethod: 'CUSTOM', shares: [{ memberId: me.id, amount: '9000' }, { memberId: partner.id, amount: '3000' }] });

    const plan = await fixedCosts();

    expect(plan.household).toEqual({ fixedCostsSatang: 1200000 });
    expect(plan.members).toEqual([
      { member: mine(me), fixedCostsSatang: 900000, recurringIncomeSatang: 3000000, plannedLeftoverSatang: 2100000 },
      { member: theirs(partner), fixedCostsSatang: 300000, recurringIncomeSatang: 2000000, plannedLeftoverSatang: 1700000 },
    ]);
    expect(plan.recurringEntries.map((recurringEntry: { id: string }) => recurringEntry.id)).toEqual([condo.id]);
    expect(plan.recurringIncomes).toEqual([
      {
        id: myPay.id,
        title: 'เงินเดือนสมมุติ',
        totalSatang: 3000000,
        category: { id: salary.id, name: 'เงินเดือน' },
        frequency: 'EVERY_CYCLE',
        dueDay: null,
        dueMonth: null,
        perCycleSatang: 3000000,
        stopped: false,
        createdBy: { id: me.id, displayName: MEMBER.displayName },
        owner: mine(me),
      },
      {
        id: theirPay.id,
        title: 'เงินเดือนของอีกคน',
        totalSatang: 2000000,
        category: { id: salary.id, name: 'เงินเดือน' },
        frequency: 'EVERY_CYCLE',
        dueDay: null,
        dueMonth: null,
        perCycleSatang: 2000000,
        stopped: false,
        createdBy: { id: me.id, displayName: MEMBER.displayName },
        owner: theirs(partner),
      },
    ]);
  });

  it('goes below zero when a member’s fixed costs are more than the recurring income', async () => {
    const { me, partner, addedIncome, addedExpense, fixedCosts } = await household();
    await addedIncome({ amount: '10000' });
    await addedExpense({ amount: '12000.25' });

    expect((await fixedCosts()).members).toEqual([
      { member: mine(me), fixedCostsSatang: 1200025, recurringIncomeSatang: 1000000, plannedLeftoverSatang: -200025 },
      { member: theirs(partner), fixedCostsSatang: 0, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
    ]);
  });

  it('has no planned leftover for a member without recurring income, even with fixed costs', async () => {
    const { me, partner, addedExpense, fixedCosts } = await household();
    await addedExpense({ amount: '12000', splitMethod: 'HALF' });

    expect((await fixedCosts()).members).toEqual([
      { member: mine(me), fixedCostsSatang: 600000, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
      { member: theirs(partner), fixedCostsSatang: 600000, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
    ]);
  });

  it('is the whole recurring income when the member has no fixed costs', async () => {
    const { me, addedIncome, fixedCosts } = await household();
    await addedIncome({ amount: '30000' });

    expect((await fixedCosts()).members[0]).toEqual({ member: mine(me), fixedCostsSatang: 0, recurringIncomeSatang: 3000000, plannedLeftoverSatang: 3000000 });
  });

  it('adds up every recurring income of a member, counting a twelfth of a yearly one rounded to the satang', async () => {
    const { me, bonus, addedIncome, fixedCosts } = await household();
    await addedIncome({ amount: '30000' });
    const yearly = await addedIncome({ title: 'โบนัสสมมุติ', amount: '100000', categoryId: bonus.id, frequency: 'YEARLY', dueDay: 15, dueMonth: 12 });

    const plan = await fixedCosts();

    expect(plan.members[0]).toEqual({ member: mine(me), fixedCostsSatang: 0, recurringIncomeSatang: 3833333, plannedLeftoverSatang: 3833333 });
    expect(plan.recurringIncomes.find((income: { id: string }) => income.id === yearly.id)).toMatchObject({ totalSatang: 10000000, perCycleSatang: 833333, frequency: 'YEARLY', dueDay: 15, dueMonth: 12 });
  });

  it('never counts recurring income in the fixed costs, nor under the budget of any category', async () => {
    const { api, me, partner, housing, addedIncome, addedExpense, fixedCosts } = await household();
    await addedExpense({ amount: '12000' });
    const before = await fixedCosts();
    expect((await api.put(`/budgets/${housing.id}`, { scope: 'HOUSEHOLD', amount: '15000' })).status).toBe(200);

    await addedIncome({ amount: '30000' });
    await addedIncome({ amount: '20000', ownerId: partner.id });
    const after = await fixedCosts();

    expect(before.household).toEqual({ fixedCostsSatang: 1200000 });
    expect(after.household).toEqual({ fixedCostsSatang: 1500000 });
    expect(after.members.map((costs: { fixedCostsSatang: number }) => costs.fixedCostsSatang)).toEqual([750000, 750000]);
    expect(after.recurringEntries).toEqual([]);
    expect(after.budgets[0].recurringEntries).toHaveLength(1);
    expect(after.members[0]).toMatchObject({ member: mine(me), plannedLeftoverSatang: 2250000 });
  });

  it('lists recurring incomes with a due day first by day, then those without, in the order they were added', async () => {
    const { addedIncome, fixedCosts } = await household();
    const noDueDay = await addedIncome({ title: 'ไม่มีวัน' });
    const late = await addedIncome({ title: 'ปลายเดือน', dueDay: 28 });
    const early = await addedIncome({ title: 'ต้นเดือน', dueDay: 1 });

    expect((await fixedCosts()).recurringIncomes.map((income: { id: string }) => income.id)).toEqual([early.id, late.id, noDueDay.id]);
  });
});

describe('แก้ หยุด และลบรายการประจำแบบรายรับ', () => {
  it('replaces the title, amount, category, owner and due day, and the planned leftover follows', async () => {
    const { api, me, partner, bonus, addedIncome, fixedCosts } = await household();
    const pay = await addedIncome({ amount: '30000', dueDay: 25 });

    const reply = await api.put(`/recurring-entries/${pay.id}`, { title: 'โบนัสสมมุติ', amount: '18000', categoryId: bonus.id, ownerId: partner.id });

    expect(reply.status).toBe(200);
    expect(reply.body.recurringEntry).toEqual({
      id: pay.id,
      title: 'โบนัสสมมุติ',
      totalSatang: 1800000,
      category: { id: bonus.id, name: 'โบนัส' },
      frequency: 'EVERY_CYCLE',
      dueDay: null,
      dueMonth: null,
      stopped: false,
      owner: { id: partner.id, displayName: PARTNER.displayName },
    });
    expect((await fixedCosts()).members).toEqual([
      { member: mine(me), fixedCostsSatang: 0, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
      { member: theirs(partner), fixedCostsSatang: 0, recurringIncomeSatang: 1800000, plannedLeftoverSatang: 1800000 },
    ]);
  });

  it('keeps a recurring income as income when the edit names no type or the same type', async () => {
    const { api, me, salary, addedIncome, fixedCosts } = await household();
    const pay = await addedIncome();
    const edit = { title: 'เงินเดือนสมมุติ', amount: '31000', categoryId: salary.id, ownerId: me.id };

    const withoutType = await api.put(`/recurring-entries/${pay.id}`, edit);
    const withSameType = await api.put(`/recurring-entries/${pay.id}`, { ...edit, type: 'INCOME' });

    expect(withoutType.status).toBe(200);
    expect(withSameType.status).toBe(200);
    const plan = await fixedCosts();
    expect(plan.recurringIncomes.map((income: { id: string }) => income.id)).toEqual([pay.id]);
    expect(plan.recurringEntries).toEqual([]);
  });

  it('refuses to turn a recurring income into an expense, or an expense into income, and changes nothing', async () => {
    const { api, me, housing, salary, addedIncome, addedExpense, fixedCosts } = await household();
    const pay = await addedIncome({ amount: '30000' });
    const condo = await addedExpense({ amount: '12000' });

    const toExpense = await api.put(`/recurring-entries/${pay.id}`, { type: 'EXPENSE', title: 'ค่าคอนโดสมมุติ', amount: '5000', categoryId: housing.id });
    const toIncome = await api.put(`/recurring-entries/${condo.id}`, { type: 'INCOME', title: 'เงินเดือนสมมุติ', amount: '5000', categoryId: salary.id, ownerId: me.id });
    const unknownType = await api.put(`/recurring-entries/${pay.id}`, { type: 'LOAN_OUT', title: 'เงินเดือนสมมุติ', amount: '5000', categoryId: salary.id, ownerId: me.id });

    expect(toExpense.status).toBe(400);
    expect(toExpense.body.code).toBe('TYPE_NOT_CHANGEABLE');
    expect(toIncome.body.code).toBe('TYPE_NOT_CHANGEABLE');
    expect(unknownType.body.code).toBe('INVALID_RECURRING_ENTRY_TYPE');
    expect((await fixedCosts()).members[0]).toEqual({ member: mine(me), fixedCostsSatang: 1200000, recurringIncomeSatang: 3000000, plannedLeftoverSatang: 1800000 });
  });

  it('refuses an edit that takes the owner away or moves it to an expense category', async () => {
    const { api, housing, salary, addedIncome } = await household();
    const pay = await addedIncome();

    const withoutOwner = await api.put(`/recurring-entries/${pay.id}`, { title: 'เงินเดือนสมมุติ', amount: '30000', categoryId: salary.id });
    const inExpenseCategory = await api.put(`/recurring-entries/${pay.id}`, { title: 'เงินเดือนสมมุติ', amount: '30000', categoryId: housing.id, ownerId: null });

    expect(withoutOwner.body.code).toBe('OWNER_REQUIRED');
    expect(inExpenseCategory.body.code).toBe('CATEGORY_NOT_INCOME');
  });

  it('leaves a stopped recurring income out of the recurring income, lists it last, and counts it again once back in use', async () => {
    const { api, me, addedIncome, addedExpense, fixedCosts } = await household();
    const stoppedPay = await addedIncome({ title: 'งานเก่า', amount: '30000' });
    const pay = await addedIncome({ title: 'งานใหม่', amount: '25000' });
    await addedExpense({ amount: '12000' });

    const stopped = await api.patch(`/recurring-entries/${stoppedPay.id}`, { stopped: true });
    const whileStopped = await fixedCosts();
    await api.patch(`/recurring-entries/${stoppedPay.id}`, { stopped: false });
    const backInUse = await fixedCosts();

    expect(stopped.status).toBe(200);
    expect(stopped.body.recurringEntry).toMatchObject({ id: stoppedPay.id, stopped: true, owner: { id: me.id, displayName: MEMBER.displayName } });
    expect(whileStopped.members[0]).toEqual({ member: mine(me), fixedCostsSatang: 1200000, recurringIncomeSatang: 2500000, plannedLeftoverSatang: 1300000 });
    expect(whileStopped.recurringIncomes.map((income: { id: string; stopped: boolean }) => [income.id, income.stopped])).toEqual([
      [pay.id, false],
      [stoppedPay.id, true],
    ]);
    expect(backInUse.members[0]).toEqual({ member: mine(me), fixedCostsSatang: 1200000, recurringIncomeSatang: 5500000, plannedLeftoverSatang: 4300000 });
  });

  it('has no planned leftover for a member whose every recurring income is stopped', async () => {
    const { api, me, addedIncome, fixedCosts } = await household();
    const pay = await addedIncome({ amount: '30000' });

    await api.patch(`/recurring-entries/${pay.id}`, { stopped: true });

    expect((await fixedCosts()).members[0]).toEqual({ member: mine(me), fixedCostsSatang: 0, recurringIncomeSatang: 0, plannedLeftoverSatang: null });
  });

  it('takes a deleted recurring income out of the plan, and frees its category to be deleted', async () => {
    const { api, me, salary, addedIncome, fixedCosts } = await household();
    const pay = await addedIncome({ amount: '30000' });
    const whileUsed = await api.delete(`/categories/${salary.id}`);

    const deleted = await api.delete(`/recurring-entries/${pay.id}`);

    expect(whileUsed.status).toBe(409);
    expect(deleted.status).toBe(204);
    const plan = await fixedCosts();
    expect(plan.recurringIncomes).toEqual([]);
    expect(plan.members[0]).toEqual({ member: mine(me), fixedCostsSatang: 0, recurringIncomeSatang: 0, plannedLeftoverSatang: null });
    expect((await api.delete(`/categories/${salary.id}`)).status).toBe(204);
  });

  it('keeps the income category of a recurring income after the category is hidden', async () => {
    const { api, me, salary, addedIncome } = await household();
    const pay = await addedIncome();
    await api.patch(`/categories/${salary.id}`, { hidden: true });

    const reply = await api.put(`/recurring-entries/${pay.id}`, { title: 'เงินเดือนสมมุติ', amount: '32000', categoryId: salary.id, ownerId: me.id });

    expect(reply.status).toBe(200);
    expect(reply.body.recurringEntry.totalSatang).toBe(3200000);
  });
});
