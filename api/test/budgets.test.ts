import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FOOD_AND_DRINKS_KEY } from '../src/categories/default-categories';
import { seedDefaultCategories } from '../src/categories/seed-default-categories';
import { householdOfTwo, MEMBER, PARTNER } from './fixtures';
import { client, resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const SECOND_OF_DECEMBER_IN_BANGKOK = new Date('2026-12-02T05:00:00.000Z');
const TENTH_OF_NOVEMBER_IN_BANGKOK = new Date('2026-11-10T05:00:00.000Z');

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

interface BudgetStatus {
  budgetSatang: number;
  spentSatang: number;
  remainingSatang: number;
  overBudget: boolean;
  overBudgetSatang: number | null;
  dailyAllowanceSatang: number | null;
  remainingDailyAllowanceSatang: number | null;
  expectedSpentSatang: number | null;
  againstExpectedSatang: number | null;
}

interface MemberBudgetRow extends BudgetStatus {
  member: { id: string; displayName: string; slot: number };
}

interface CategoryBudget {
  category: { id: string; name: string; hidden: boolean; system: boolean };
  scope: string;
  dailyAllowanceEnabled: boolean;
  members: MemberBudgetRow[];
}

interface HouseholdCategoryBudget extends Omit<CategoryBudget, 'members'> {
  household: BudgetStatus;
}

async function household() {
  const { api, me, partner } = await householdOfTwo(t);
  await seedDefaultCategories(t.db);
  const food = await t.db.category.findUniqueOrThrow({ where: { key: FOOD_AND_DRINKS_KEY } });
  const travel = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'เดินทาง', sortOrder: 5 } });
  const shopping = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'ช้อปปิ้ง', sortOrder: 3 } });
  const salary = await t.db.category.create({ data: { kind: 'INCOME', name: 'เงินเดือน', sortOrder: 0 } });
  const record = async (fields: Record<string, unknown>) => {
    const reply = await api.post('/entries', { title: 'รายการทดสอบ', ...fields });
    expect(reply.status).toBe(201);
    return reply.body.entry as { id: string };
  };
  const setBudget = (categoryId: string, members: unknown, as = api) => as.put(`/budgets/${categoryId}`, { members });
  const setHouseholdBudget = (categoryId: string, amount: unknown) => api.put(`/budgets/${categoryId}`, { scope: 'HOUSEHOLD', amount });
  const setBudgetOf = async (categoryId: string, amounts: [string, string][]) => {
    const reply = await setBudget(
      categoryId,
      amounts.map(([memberId, amount]) => ({ memberId, amount })),
    );
    expect(reply.status).toBe(200);
  };
  const setBudgetOn = async (instant: Date, categoryId: string, amounts: [string, string][]) => {
    const today = clock.now();
    clock.set(instant);
    await setBudgetOf(categoryId, amounts);
    clock.set(today);
  };
  const budgets = async (query = '') => {
    const reply = await api.get(`/budgets${query}`);
    expect(reply.status).toBe(200);
    const rows = reply.body.budgets as CategoryBudget[];
    const of = (categoryId: string) => rows.find((row) => row.category.id === categoryId);
    return { body: reply.body, rows, of, householdOf: (categoryId: string) => of(categoryId) as HouseholdCategoryBudget | undefined };
  };
  return { api, me, partner, food, travel, shopping, salary, record, setBudget, setHouseholdBudget, setBudgetOf, setBudgetOn, budgets };
}

describe('ตั้งงบรายคนของหมวดรายจ่าย', () => {
  it('sets a personal budget of a different amount for each member', async () => {
    const { me, partner, travel, setBudget, budgets } = await household();

    const reply = await setBudget(travel.id, [
      { memberId: me.id, amount: '1500' },
      { memberId: partner.id, amount: '800.50' },
    ]);

    expect(reply.status).toBe(200);
    expect((await budgets()).of(travel.id)).toEqual({
      category: { id: travel.id, name: 'เดินทาง', hidden: false, system: false },
      scope: 'PERSONAL',
      dailyAllowanceEnabled: false,
      members: [
        {
          member: { id: me.id, displayName: MEMBER.displayName, slot: 1 },
          budgetSatang: 150000,
          spentSatang: 0,
          remainingSatang: 150000,
          overBudget: false,
          overBudgetSatang: null,
          dailyAllowanceSatang: null,
          remainingDailyAllowanceSatang: null,
          expectedSpentSatang: null,
          againstExpectedSatang: null,
        },
        {
          member: { id: partner.id, displayName: PARTNER.displayName, slot: 2 },
          budgetSatang: 80050,
          spentSatang: 0,
          remainingSatang: 80050,
          overBudget: false,
          overBudgetSatang: null,
          dailyAllowanceSatang: null,
          remainingDailyAllowanceSatang: null,
          expectedSpentSatang: null,
          againstExpectedSatang: null,
        },
      ],
    });
  });
});

describe('งบรายคนของคนเดียว', () => {
  it('sets a personal budget for one member only, and the other member has none', async () => {
    const { me, travel, setBudgetOf, budgets } = await household();

    await setBudgetOf(travel.id, [[me.id, '1500']]);

    expect((await budgets()).of(travel.id)?.members.map((row) => [row.member.id, row.budgetSatang])).toEqual([[me.id, 150000]]);
  });

  it('takes away the budget of a member left out when the budget is changed', async () => {
    const { me, partner, travel, setBudgetOf, budgets } = await household();
    await setBudgetOf(travel.id, [
      [me.id, '1500'],
      [partner.id, '800'],
    ]);

    await setBudgetOf(travel.id, [[partner.id, '900']]);

    expect((await budgets()).of(travel.id)?.members.map((row) => [row.member.id, row.budgetSatang])).toEqual([[partner.id, 90000]]);
  });
});

describe('ยอดที่ใช้ไปของงบรายคน', () => {
  it('counts each member own shares of the expenses of that category in the cycle, and nothing else', async () => {
    const { me, partner, travel, shopping, salary, record, setBudgetOf, budgets } = await household();
    await setBudgetOf(travel.id, [
      [me.id, '1500'],
      [partner.id, '800'],
    ]);
    await setBudgetOf(shopping.id, [[me.id, '900']]);
    await record({ amount: '300', categoryId: travel.id, splitMethod: 'HALF', date: '2026-11-28' });
    await record({ amount: '450', categoryId: travel.id, date: '2026-11-30' });
    await record({ amount: '80', categoryId: travel.id, soloMemberId: partner.id });
    await record({ amount: '999', categoryId: travel.id, date: '2026-11-26' });
    await record({ amount: '700', categoryId: shopping.id });
    await record({ type: 'INCOME', amount: '5000', categoryId: salary.id });
    await record({ type: 'LOAN_OUT', amount: '2000' });
    await record({ type: 'LOAN_REPAYMENT', amount: '300' });

    const [mine, theirs] = (await budgets()).of(travel.id)!.members;

    expect(mine).toMatchObject({ spentSatang: 60000, remainingSatang: 90000, overBudget: false, overBudgetSatang: null });
    expect(theirs).toMatchObject({ spentSatang: 23000, remainingSatang: 57000, overBudget: false, overBudgetSatang: null });
    expect((await budgets()).of(shopping.id)?.members[0]).toMatchObject({ spentSatang: 70000, remainingSatang: 20000 });
  });

  it('says how far over budget a member is once they spent more than the budget', async () => {
    const { me, travel, record, setBudgetOf, budgets } = await household();
    await setBudgetOf(travel.id, [[me.id, '500']]);
    await record({ amount: '620.25', categoryId: travel.id });

    expect((await budgets()).of(travel.id)?.members[0]).toMatchObject({
      spentSatang: 62025,
      remainingSatang: -12025,
      overBudget: true,
      overBudgetSatang: 12025,
      dailyAllowanceSatang: null,
      remainingDailyAllowanceSatang: null,
      expectedSpentSatang: null,
      againstExpectedSatang: null,
    });
  });

  it('is not over budget when the budget is spent exactly', async () => {
    const { me, travel, record, setBudgetOf, budgets } = await household();
    await setBudgetOf(travel.id, [[me.id, '500']]);
    await record({ amount: '500', categoryId: travel.id });

    expect((await budgets()).of(travel.id)?.members[0]).toMatchObject({ remainingSatang: 0, overBudget: false, overBudgetSatang: null });
  });
});

describe('งบทุกหมวดของรอบบัญชี', () => {
  it('lists only categories with a budget, in the order the categories are set, with the logged-in member first', async () => {
    const { me, partner, food, travel, shopping, setBudgetOf } = await household();
    await setBudgetOf(travel.id, [[me.id, '1500']]);
    await setBudgetOf(shopping.id, [
      [me.id, '700'],
      [partner.id, '600'],
    ]);
    await setBudgetOf(food.id, [[partner.id, '5600']]);
    const partnerApi = client(t.baseUrl);
    await partnerApi.post('/auth/login', { username: PARTNER.username, password: PARTNER.password });

    const reply = await partnerApi.get('/budgets');

    expect(reply.status).toBe(200);
    expect(reply.body.cycle).toMatchObject({ start: '2026-11-27', end: '2026-12-24', days: 28 });
    expect(reply.body.today).toBe('2026-12-02');
    expect(reply.body.changeable).toBe(true);
    const rows = reply.body.budgets as CategoryBudget[];
    expect(rows.map((row) => [row.category.name, row.members.map((member) => member.member.id)])).toEqual([
      ['อาหารและเครื่องดื่ม', [partner.id]],
      ['ช้อปปิ้ง', [partner.id, me.id]],
      ['เดินทาง', [me.id]],
    ]);
  });

  it('answers no budgets before any is set', async () => {
    const { budgets } = await household();

    expect((await budgets()).rows).toEqual([]);
  });

  it('keeps showing the budget of a category that was hidden later', async () => {
    const { api, me, travel, setBudgetOf, budgets } = await household();
    await setBudgetOf(travel.id, [[me.id, '1500']]);

    expect((await api.patch(`/categories/${travel.id}`, { hidden: true })).status).toBe(200);

    expect((await budgets()).of(travel.id)).toMatchObject({ category: { hidden: true }, members: [{ budgetSatang: 150000 }] });
  });

  it('keeps the daily allowance on for food, and off for a new budget of another category', async () => {
    const { me, food, travel, setBudgetOf, budgets, api } = await household();

    await setBudgetOf(food.id, [[me.id, '5600']]);
    await setBudgetOf(travel.id, [[me.id, '1500']]);

    const { of } = await budgets();
    expect([of(food.id)?.category.system, of(travel.id)?.category.system]).toEqual([true, false]);
    expect([of(food.id)?.dailyAllowanceEnabled, of(travel.id)?.dailyAllowanceEnabled]).toEqual([true, false]);
    const foodBudget = (await api.get('/food-budget')).body.members[0];
    expect(foodBudget).toMatchObject({ budgetSatang: 560000, dailyAllowanceSatang: 20000 });
  });

  it('shows another cycle with what was spent in it, and nothing about today', async () => {
    const { me, travel, record, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, travel.id, [[me.id, '1500']]);
    await record({ amount: '400', categoryId: travel.id, date: '2026-11-05' });
    await record({ amount: '90', categoryId: travel.id });

    const { body, of } = await budgets('?cycle=2026-11-01');

    expect(body.cycle).toMatchObject({ start: '2026-10-27', end: '2026-11-26' });
    expect(body.today).toBeNull();
    expect(body.changeable).toBe(false);
    expect(of(travel.id)?.members[0]).toMatchObject({ budgetSatang: 150000, spentSatang: 40000 });
  });

  it('can be changed in a cycle that has not started, since a change made today reaches it too', async () => {
    const { budgets } = await household();

    const { body } = await budgets('?cycle=2026-12-25');

    expect(body).toMatchObject({ today: null, changeable: true });
  });

  it('is closed to visitors without a session', async () => {
    const { me, travel, budgets } = await household();
    const visitor = client(t.baseUrl);

    const read = await visitor.get('/budgets');
    const write = await visitor.put(`/budgets/${travel.id}`, { members: [{ memberId: me.id, amount: '1' }] });
    const remove = await visitor.delete(`/budgets/${travel.id}`);

    expect([read.status, write.status, remove.status]).toEqual([401, 401, 401]);
    expect((await budgets()).rows).toEqual([]);
  });
});

describe('ค่าที่ตั้งเป็นงบไม่ได้', () => {
  it('refuses a budget for an income category', async () => {
    const { me, salary, setBudget, budgets } = await household();

    const reply = await setBudget(salary.id, [{ memberId: me.id, amount: '1000' }]);

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'NOT_EXPENSE_CATEGORY', message: 'ตั้งงบได้เฉพาะหมวดรายจ่าย' });
    expect((await budgets()).rows).toEqual([]);
  });

  it('refuses a budget for a hidden category, and a change to the budget it had', async () => {
    const { api, me, travel, shopping, setBudget, setBudgetOf, budgets } = await household();
    await setBudgetOf(shopping.id, [[me.id, '700']]);
    await api.patch(`/categories/${travel.id}`, { hidden: true });
    await api.patch(`/categories/${shopping.id}`, { hidden: true });

    const replies = [
      await setBudget(travel.id, [{ memberId: me.id, amount: '1000' }]),
      await setBudget(shopping.id, [{ memberId: me.id, amount: '900' }]),
    ];

    expect(replies.map((reply) => [reply.status, reply.body.code])).toEqual([
      [400, 'CATEGORY_HIDDEN'],
      [400, 'CATEGORY_HIDDEN'],
    ]);
    expect((await budgets()).rows.map((row) => [row.category.id, row.members[0].budgetSatang])).toEqual([[shopping.id, 70000]]);
  });

  it.each(['00000000-0000-4000-8000-000000000000', 'not-a-uuid'])('answers that category %j was not found', async (categoryId) => {
    const { me, setBudget } = await household();

    const reply = await setBudget(categoryId, [{ memberId: me.id, amount: '1000' }]);

    expect(reply.status).toBe(404);
    expect(reply.body).toEqual({ code: 'CATEGORY_NOT_FOUND', message: 'ไม่พบหมวดนี้' });
  });

  it.each([
    ['0', 'AMOUNT_NOT_POSITIVE'],
    ['-100', 'AMOUNT_NOT_POSITIVE'],
    ['abc', 'INVALID_AMOUNT'],
    [1500, 'INVALID_AMOUNT'],
    ['', 'AMOUNT_REQUIRED'],
    ['10000000', 'AMOUNT_TOO_LARGE'],
  ])('refuses %j as an amount and keeps the budget that was set', async (amount, code) => {
    const { me, partner, travel, setBudget, setBudgetOf, budgets } = await household();
    await setBudgetOf(travel.id, [[me.id, '1500']]);

    const reply = await setBudget(travel.id, [
      { memberId: partner.id, amount: '800' },
      { memberId: me.id, amount },
    ]);

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe(code);
    expect((await budgets()).of(travel.id)?.members.map((row) => row.budgetSatang)).toEqual([150000]);
  });

  it.each([
    ['no members', [], 'BUDGET_MEMBERS_REQUIRED'],
    ['members that are not a list', 'everyone', 'BUDGET_MEMBERS_REQUIRED'],
    ['a member outside the household', [{ memberId: '00000000-0000-4000-8000-000000000000', amount: '100' }], 'MEMBER_NOT_FOUND'],
    ['a member without an id', [{ amount: '100' }], 'MEMBER_NOT_FOUND'],
  ])('refuses %s', async (_, members, code) => {
    const { travel, setBudget, budgets } = await household();

    const reply = await setBudget(travel.id, members);

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe(code);
    expect((await budgets()).rows).toEqual([]);
  });

  it('refuses one member listed twice', async () => {
    const { me, travel, setBudget, budgets } = await household();

    const reply = await setBudget(travel.id, [
      { memberId: me.id, amount: '100' },
      { memberId: me.id, amount: '200' },
    ]);

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe('DUPLICATE_BUDGET_MEMBER');
    expect((await budgets()).rows).toEqual([]);
  });
});

describe('ลบงบ', () => {
  it('has no budget from the current cycle, and keeps it in the cycle before', async () => {
    const { api, me, partner, travel, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, travel.id, [
      [me.id, '1500'],
      [partner.id, '800'],
    ]);

    const reply = await api.delete(`/budgets/${travel.id}`);

    expect(reply.status).toBe(204);
    expect((await budgets()).of(travel.id)).toBeUndefined();
    expect((await budgets('?cycle=2026-12-25')).of(travel.id)).toBeUndefined();
    expect((await budgets('?cycle=2026-11-01')).of(travel.id)?.members.map((row) => row.budgetSatang)).toEqual([150000, 80000]);
  });

  it('removes the budget of a hidden category', async () => {
    const { api, me, travel, setBudgetOf, budgets } = await household();
    await setBudgetOf(travel.id, [[me.id, '1500']]);
    await api.patch(`/categories/${travel.id}`, { hidden: true });

    expect((await api.delete(`/budgets/${travel.id}`)).status).toBe(204);

    expect((await budgets()).rows).toEqual([]);
  });

  it('takes a budget set again after it was removed', async () => {
    const { api, me, travel, setBudgetOf, budgets } = await household();
    await setBudgetOf(travel.id, [[me.id, '1500']]);
    await api.delete(`/budgets/${travel.id}`);
    clock.advanceDays(1);

    await setBudgetOf(travel.id, [[me.id, '900']]);

    expect((await budgets()).of(travel.id)?.members[0].budgetSatang).toBe(90000);
  });

  it('answers that a category without a budget in the current cycle has none to remove', async () => {
    const { api, me, travel, setBudgetOf } = await household();
    await setBudgetOf(travel.id, [[me.id, '1500']]);
    await api.delete(`/budgets/${travel.id}`);

    const replies = [await api.delete(`/budgets/${travel.id}`), await api.delete('/budgets/not-a-uuid')];

    expect(replies.map((reply) => [reply.status, reply.body.code])).toEqual([
      [404, 'BUDGET_NOT_FOUND'],
      [404, 'CATEGORY_NOT_FOUND'],
    ]);
  });
});

describe('ประวัติของงบหมวดอื่น', () => {
  it('gives a budget changed mid-cycle to the whole current cycle and the cycles after, and keeps the old budget for cycles before', async () => {
    const { partner, me, travel, record, setBudgetOf, setBudgetOn, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, travel.id, [[me.id, '1500']]);
    await record({ amount: '1200', categoryId: travel.id, date: '2026-11-28' });

    await setBudgetOf(travel.id, [
      [me.id, '1000'],
      [partner.id, '500'],
    ]);

    expect((await budgets()).of(travel.id)?.members.map((row) => [row.budgetSatang, row.overBudget])).toEqual([
      [100000, true],
      [50000, false],
    ]);
    expect((await budgets('?cycle=2026-12-25')).of(travel.id)?.members).toHaveLength(2);
    expect((await budgets('?cycle=2026-11-01')).of(travel.id)?.members.map((row) => row.budgetSatang)).toEqual([150000]);
  });

  it('takes the last of two changes made on the same day', async () => {
    const { me, travel, setBudgetOf, budgets } = await household();
    await setBudgetOf(travel.id, [[me.id, '1500']]);

    await setBudgetOf(travel.id, [[me.id, '1200']]);

    expect((await budgets()).of(travel.id)?.members.map((row) => row.budgetSatang)).toEqual([120000]);
    expect(await t.db.budget.count({ where: { categoryId: travel.id, memberId: me.id } })).toBe(1);
  });

  it('keeps one budget when both members change it on the same day at once', async () => {
    const { api, me, partner, travel, budgets } = await household();
    const partnerApi = client(t.baseUrl);
    await partnerApi.post('/auth/login', { username: PARTNER.username, password: PARTNER.password });

    const replies = await Promise.all(
      Array.from({ length: 8 }, (_, round) =>
        (round % 2 === 0 ? api : partnerApi).put(`/budgets/${travel.id}`, { members: [{ memberId: me.id, amount: '1500' }] }),
      ),
    );

    expect(replies.map((reply) => reply.status)).toEqual(Array.from({ length: 8 }, () => 200));
    expect((await budgets()).of(travel.id)?.members.map((row) => row.member.id)).toEqual([me.id]);
    expect(await t.db.budget.count({ where: { categoryId: travel.id } })).toBe(3);
    expect(await t.db.budget.count({ where: { categoryId: travel.id, memberId: partner.id, amountSatang: null } })).toBe(1);
    expect(await t.db.budget.count({ where: { categoryId: travel.id, memberId: null, scope: 'HOUSEHOLD', amountSatang: null } })).toBe(1);
  });
});

describe('งบรวมของบ้าน', () => {
  it('counts the full amount of each expense of that category in the cycle, a shared one once', async () => {
    const { partner, travel, shopping, record, setHouseholdBudget, budgets } = await household();
    expect((await setHouseholdBudget(travel.id, '2000')).status).toBe(200);
    await record({ amount: '300', categoryId: travel.id, splitMethod: 'HALF', date: '2026-11-28' });
    await record({ amount: '450', categoryId: travel.id, date: '2026-11-30' });
    await record({ amount: '80', categoryId: travel.id, soloMemberId: partner.id });
    await record({ amount: '999', categoryId: travel.id, date: '2026-11-26' });
    await record({ amount: '700', categoryId: shopping.id });
    await record({ type: 'LOAN_OUT', amount: '2000' });

    expect((await budgets()).householdOf(travel.id)).toEqual({
      category: { id: travel.id, name: 'เดินทาง', hidden: false, system: false },
      scope: 'HOUSEHOLD',
      dailyAllowanceEnabled: false,
      household: {
        budgetSatang: 200000,
        spentSatang: 83000,
        remainingSatang: 117000,
        overBudget: false,
        overBudgetSatang: null,
        dailyAllowanceSatang: null,
        remainingDailyAllowanceSatang: null,
        expectedSpentSatang: null,
        againstExpectedSatang: null,
      },
    });
  });

  it('says how far over budget the household is once it spent more than the budget', async () => {
    const { travel, record, setHouseholdBudget, budgets } = await household();
    await setHouseholdBudget(travel.id, '500');
    await record({ amount: '620.25', categoryId: travel.id, splitMethod: 'HALF' });

    expect((await budgets()).householdOf(travel.id)?.household).toEqual({
      budgetSatang: 50000,
      spentSatang: 62025,
      remainingSatang: -12025,
      overBudget: true,
      overBudgetSatang: 12025,
      dailyAllowanceSatang: null,
      remainingDailyAllowanceSatang: null,
      expectedSpentSatang: null,
      againstExpectedSatang: null,
    });
  });

  it('answers the household budget that was set', async () => {
    const { travel, setHouseholdBudget } = await household();

    const reply = await setHouseholdBudget(travel.id, '2000.50');

    expect(reply.status).toBe(200);
    expect(reply.body).toEqual({ budget: { categoryId: travel.id, scope: 'HOUSEHOLD', budgetSatang: 200050 } });
  });

  it('turns a personal budget into a household budget from the current cycle, and keeps it personal in the cycle before', async () => {
    const { me, partner, travel, setBudgetOn, setHouseholdBudget, budgets } = await household();
    await setBudgetOn(TENTH_OF_NOVEMBER_IN_BANGKOK, travel.id, [
      [me.id, '1500'],
      [partner.id, '800'],
    ]);

    await setHouseholdBudget(travel.id, '2000');

    expect((await budgets()).householdOf(travel.id)).toMatchObject({ scope: 'HOUSEHOLD', household: { budgetSatang: 200000 } });
    expect((await budgets()).of(travel.id)).not.toHaveProperty('members');
    expect((await budgets('?cycle=2026-12-25')).of(travel.id)?.scope).toBe('HOUSEHOLD');
    const before = (await budgets('?cycle=2026-11-01')).of(travel.id);
    expect(before).not.toHaveProperty('household');
    expect([before?.scope, before?.members.map((row) => row.budgetSatang)]).toEqual(['PERSONAL', [150000, 80000]]);
  });

  it('keeps only one kind of budget when the kind changes back and forth on the same day', async () => {
    const { api, me, travel, setBudgetOf, setHouseholdBudget, budgets } = await household();
    await setBudgetOf(travel.id, [[me.id, '1500']]);
    await setHouseholdBudget(travel.id, '2000');

    expect((await budgets()).rows.map((row) => [row.category.id, row.scope])).toEqual([[travel.id, 'HOUSEHOLD']]);

    const reply = await api.put(`/budgets/${travel.id}`, { scope: 'PERSONAL', members: [{ memberId: me.id, amount: '900' }] });

    expect(reply.body).toEqual({ budget: { categoryId: travel.id, scope: 'PERSONAL', members: [{ memberId: me.id, budgetSatang: 90000 }] } });
    const row = (await budgets()).of(travel.id);
    expect(row).not.toHaveProperty('household');
    expect([row?.scope, row?.members.map((member) => member.budgetSatang)]).toEqual(['PERSONAL', [90000]]);
  });

  it('keeps one kind of budget when one member sets it personal and the other sets it for the household at once', async () => {
    const { api, me, travel } = await household();
    const partnerApi = client(t.baseUrl);
    await partnerApi.post('/auth/login', { username: PARTNER.username, password: PARTNER.password });

    const replies = await Promise.all(
      Array.from({ length: 8 }, (_, round) =>
        round % 2 === 0
          ? api.put(`/budgets/${travel.id}`, { members: [{ memberId: me.id, amount: '1500' }] })
          : partnerApi.put(`/budgets/${travel.id}`, { scope: 'HOUSEHOLD', amount: '2000' }),
      ),
    );

    expect(replies.map((reply) => reply.status)).toEqual(Array.from({ length: 8 }, () => 200));
    const stored = await t.db.budget.findMany({ where: { categoryId: travel.id, amountSatang: { not: null } } });
    expect(new Set(stored.map((value) => value.scope)).size).toBe(1);
  });

  it('removes a household budget from the current cycle, and keeps it in the cycle before', async () => {
    const { api, travel, setHouseholdBudget, budgets } = await household();
    clock.set(TENTH_OF_NOVEMBER_IN_BANGKOK);
    await setHouseholdBudget(travel.id, '2000');
    clock.set(SECOND_OF_DECEMBER_IN_BANGKOK);

    expect((await api.delete(`/budgets/${travel.id}`)).status).toBe(204);

    expect((await budgets()).rows).toEqual([]);
    expect((await budgets('?cycle=2026-11-01')).householdOf(travel.id)?.household.budgetSatang).toBe(200000);
  });

  it('refuses a household budget for food and drinks, and keeps the food budget personal', async () => {
    const { me, food, setBudgetOf, setHouseholdBudget, budgets } = await household();
    await setBudgetOf(food.id, [[me.id, '5600']]);

    const reply = await setHouseholdBudget(food.id, '9000');

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'FOOD_BUDGET_PERSONAL_ONLY', message: 'งบค่ากินตั้งได้แค่งบรายคน' });
    const row = (await budgets()).of(food.id);
    expect([row?.scope, row?.members.map((member) => member.budgetSatang)]).toEqual(['PERSONAL', [560000]]);
  });

  it.each([
    ['nothing', undefined, 'AMOUNT_REQUIRED'],
    ['zero', '0', 'AMOUNT_NOT_POSITIVE'],
    ['a number instead of text', 2000, 'INVALID_AMOUNT'],
  ])('refuses %s as the household amount and keeps the budget that was set', async (_, amount, code) => {
    const { me, travel, setBudgetOf, setHouseholdBudget, budgets } = await household();
    await setBudgetOf(travel.id, [[me.id, '1500']]);

    const reply = await setHouseholdBudget(travel.id, amount);

    expect([reply.status, reply.body.code]).toEqual([400, code]);
    expect((await budgets()).of(travel.id)?.members.map((member) => member.budgetSatang)).toEqual([150000]);
  });

  it.each([['SHARED'], [''], [null]])('refuses %j as the kind of budget', async (scope) => {
    const { me, travel, api, budgets } = await household();

    const reply = await api.put(`/budgets/${travel.id}`, { scope, amount: '2000', members: [{ memberId: me.id, amount: '100' }] });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_BUDGET_SCOPE', message: 'เลือกว่าเป็นงบรายคนหรืองบรวมของบ้าน' });
    expect((await budgets()).rows).toEqual([]);
  });
});

describe('งบต่อวันของหมวดอื่น', () => {
  it('answers the daily allowance, the remaining daily allowance and how much should be spent by today once it is on', async () => {
    const { me, travel, record, api, budgets } = await household();
    const reply = await api.put(`/budgets/${travel.id}`, { members: [{ memberId: me.id, amount: '2800' }], dailyAllowanceEnabled: true });
    expect(reply.status).toBe(200);
    await record({ amount: '300', categoryId: travel.id, date: '2026-11-28' });
    await record({ amount: '50', categoryId: travel.id });

    const row = (await budgets()).of(travel.id);

    expect(row?.dailyAllowanceEnabled).toBe(true);
    expect(row?.members[0]).toMatchObject({
      budgetSatang: 280000,
      spentSatang: 35000,
      dailyAllowanceSatang: 10000,
      remainingDailyAllowanceSatang: 10870,
      expectedSpentSatang: 60000,
      againstExpectedSatang: 25000,
    });
  });

  it('counts the full amount of each expense for a household budget', async () => {
    const { travel, record, api, budgets } = await household();
    await api.put(`/budgets/${travel.id}`, { scope: 'HOUSEHOLD', amount: '5600', dailyAllowanceEnabled: true });
    await record({ amount: '300', categoryId: travel.id, splitMethod: 'HALF', date: '2026-11-28' });

    expect((await budgets()).householdOf(travel.id)?.household).toMatchObject({
      dailyAllowanceSatang: 20000,
      remainingDailyAllowanceSatang: 23043,
      expectedSpentSatang: 120000,
    });
  });

  it('has no remaining daily allowance left once the budget was spent before today', async () => {
    const { me, travel, record, api, budgets } = await household();
    await api.put(`/budgets/${travel.id}`, { members: [{ memberId: me.id, amount: '280' }], dailyAllowanceEnabled: true });
    await record({ amount: '400', categoryId: travel.id, date: '2026-11-28' });

    expect((await budgets()).of(travel.id)?.members[0]).toMatchObject({
      dailyAllowanceSatang: 1000,
      remainingDailyAllowanceSatang: 0,
      againstExpectedSatang: -34000,
    });
  });

  it('keeps it off for a new budget, with nothing about days', async () => {
    const { me, travel, setBudgetOf, setHouseholdBudget, shopping, budgets } = await household();
    await setBudgetOf(travel.id, [[me.id, '2800']]);
    await setHouseholdBudget(shopping.id, '2800');

    const { of, householdOf } = await budgets();
    const nothingAboutDays = {
      dailyAllowanceSatang: null,
      remainingDailyAllowanceSatang: null,
      expectedSpentSatang: null,
      againstExpectedSatang: null,
    };
    expect([of(travel.id)?.dailyAllowanceEnabled, of(shopping.id)?.dailyAllowanceEnabled]).toEqual([false, false]);
    expect(of(travel.id)?.members[0]).toMatchObject(nothingAboutDays);
    expect(householdOf(shopping.id)?.household).toMatchObject(nothingAboutDays);
  });

  it('turns it off again on the same day it was turned on', async () => {
    const { me, travel, api, budgets } = await household();
    await api.put(`/budgets/${travel.id}`, { members: [{ memberId: me.id, amount: '2800' }], dailyAllowanceEnabled: true });

    await api.put(`/budgets/${travel.id}`, { members: [{ memberId: me.id, amount: '2800' }], dailyAllowanceEnabled: false });

    const row = (await budgets()).of(travel.id);
    expect([row?.dailyAllowanceEnabled, row?.members[0].dailyAllowanceSatang]).toEqual([false, null]);
  });

  it('has no remaining daily allowance in a cycle that has ended or not started, like the food budget', async () => {
    const { me, travel, api, budgets } = await household();
    clock.set(TENTH_OF_NOVEMBER_IN_BANGKOK);
    await api.put(`/budgets/${travel.id}`, { members: [{ memberId: me.id, amount: '3100' }], dailyAllowanceEnabled: true });
    clock.set(SECOND_OF_DECEMBER_IN_BANGKOK);

    expect((await budgets('?cycle=2026-11-01')).of(travel.id)?.members[0]).toMatchObject({
      dailyAllowanceSatang: 10000,
      remainingDailyAllowanceSatang: null,
      expectedSpentSatang: 310000,
    });
    expect((await budgets('?cycle=2026-12-25')).of(travel.id)?.members[0]).toMatchObject({
      remainingDailyAllowanceSatang: null,
      expectedSpentSatang: 0,
    });
  });

  it('keeps the food daily allowance on, and answers no remaining daily allowance for food, which compares each day with the daily allowance', async () => {
    const { me, food, record, api, budgets } = await household();

    const turnedOff = await api.put(`/budgets/${food.id}`, { members: [{ memberId: me.id, amount: '7000' }], dailyAllowanceEnabled: false });
    expect([turnedOff.status, turnedOff.body]).toEqual([
      400,
      { code: 'FOOD_DAILY_ALLOWANCE_ALWAYS_ON', message: 'งบค่ากินเปิดงบต่อวันไว้เสมอ' },
    ]);
    expect((await budgets()).rows).toEqual([]);

    await api.put(`/budgets/${food.id}`, { members: [{ memberId: me.id, amount: '7000' }] });
    await record({ amount: '300', categoryId: food.id, mealKind: 'MAIN_MEAL', date: '2026-11-28' });

    const row = (await budgets()).of(food.id);
    expect(row?.dailyAllowanceEnabled).toBe(true);
    expect(row?.members[0]).toMatchObject({ dailyAllowanceSatang: 25000, remainingDailyAllowanceSatang: null, expectedSpentSatang: 150000 });
  });

  it.each([['yes'], [1], [null]])('refuses %j as whether the daily allowance is on', async (dailyAllowanceEnabled) => {
    const { me, travel, api, budgets } = await household();

    const reply = await api.put(`/budgets/${travel.id}`, { members: [{ memberId: me.id, amount: '2800' }], dailyAllowanceEnabled });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_DAILY_ALLOWANCE', message: 'เลือกว่าจะเปิดงบต่อวันหรือไม่' });
    expect((await budgets()).rows).toEqual([]);
  });
});
