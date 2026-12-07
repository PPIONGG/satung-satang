import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { householdOfTwo, loggedInAs, MEMBER, PARTNER } from './fixtures';
import { client, resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const ADDED_AT = new Date('2026-12-07T05:00:00.000Z');
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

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
  const services = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'ค่าบริการ', sortOrder: 1 } });
  const salary = await t.db.category.create({ data: { kind: 'INCOME', name: 'เงินเดือน', sortOrder: 0 } });
  const partnerApi = await loggedInAs(t, PARTNER);
  const condo = { title: 'ค่าคอนโดสมมุติ', amount: '12000', categoryId: housing.id, splitMethod: 'HALF' };
  const added = async (fields: Record<string, unknown> = {}) => {
    const reply = await api.post('/recurring-entries', { ...condo, ...fields });
    expect(reply.status).toBe(201);
    return reply.body.recurringEntry as { id: string };
  };
  const fixedCosts = async () => (await api.get('/fixed-costs')).body;
  return { api, partnerApi, me, partner, housing, services, salary, condo, added, fixedCosts };
}

const mine = (me: { id: string }) => ({ id: me.id, displayName: MEMBER.displayName, slot: 1 });
const theirs = (partner: { id: string }) => ({ id: partner.id, displayName: PARTNER.displayName, slot: 2 });

describe('แก้รายการประจำ', () => {
  it('replaces the title, amount, category and split method, and the plan follows', async () => {
    const { api, me, partner, services, added, fixedCosts } = await household();
    const { id } = await added();

    const reply = await api.put(`/recurring-entries/${id}`, {
      title: 'ค่าเน็ตสมมุติ',
      amount: '599',
      categoryId: services.id,
      splitMethod: 'SOLO',
      soloMemberId: partner.id,
    });

    expect(reply.status).toBe(200);
    expect(reply.body.recurringEntry).toEqual({
      id,
      title: 'ค่าเน็ตสมมุติ',
      totalSatang: 59900,
      category: { id: services.id, name: 'ค่าบริการ' },
      splitMethod: 'SOLO',
      frequency: 'EVERY_CYCLE',
      dueDay: null,
      dueMonth: null,
      stopped: false,
      shares: [{ member: { id: partner.id, displayName: PARTNER.displayName }, amountSatang: 59900 }],
    });
    expect(await fixedCosts()).toEqual({
      household: { fixedCostsSatang: 59900 },
      members: [
        { member: mine(me), fixedCostsSatang: 0, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
        { member: theirs(partner), fixedCostsSatang: 59900, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
      ],
      recurringIncomes: [],
      budgets: [],
      recurringEntries: [
        {
          id,
          title: 'ค่าเน็ตสมมุติ',
          totalSatang: 59900,
          category: { id: services.id, name: 'ค่าบริการ' },
          splitMethod: 'SOLO',
          frequency: 'EVERY_CYCLE',
          dueDay: null,
          dueMonth: null,
          perCycleSatang: 59900,
          stopped: false,
          createdBy: { id: me.id, displayName: MEMBER.displayName },
          shares: [{ member: theirs(partner), amountSatang: 59900, perCycleSatang: 59900 }],
        },
      ],
    });
  });

  it('takes the shares a member sets when the split method becomes custom', async () => {
    const { api, me, partner, condo, added, fixedCosts } = await household();
    const { id } = await added();

    const reply = await api.put(`/recurring-entries/${id}`, {
      ...condo,
      splitMethod: 'CUSTOM',
      shares: [
        { memberId: me.id, amount: '7500.50' },
        { memberId: partner.id, amount: '4499.50' },
      ],
    });

    expect(reply.status).toBe(200);
    const plan = await fixedCosts();
    expect(plan.household).toEqual({ fixedCostsSatang: 1200000 });
    expect(plan.members).toEqual([
      { member: mine(me), fixedCostsSatang: 750050, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
      { member: theirs(partner), fixedCostsSatang: 449950, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
    ]);
    expect(plan.recurringEntries[0].splitMethod).toBe('CUSTOM');
  });

  it('keeps the odd satang of a half with the member who added it, when the other member edits', async () => {
    const { partnerApi, me, partner, condo, added, fixedCosts } = await household();
    const { id } = await added();

    const reply = await partnerApi.put(`/recurring-entries/${id}`, { ...condo, amount: '599.01' });

    expect(reply.status).toBe(200);
    const plan = await fixedCosts();
    expect(plan.members).toEqual([
      { member: mine(me), fixedCostsSatang: 29951, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
      { member: theirs(partner), fixedCostsSatang: 29950, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
    ]);
    expect(plan.recurringEntries[0].createdBy).toEqual({ id: me.id, displayName: MEMBER.displayName });
  });

  it('makes the member who added it the only one sharing it when the edit sends no split method', async () => {
    const { partnerApi, me, partner, condo, added, fixedCosts } = await household();
    const { id } = await added();

    const reply = await partnerApi.put(`/recurring-entries/${id}`, { title: condo.title, amount: condo.amount, categoryId: condo.categoryId });

    expect(reply.status).toBe(200);
    expect((await fixedCosts()).members).toEqual([
      { member: mine(me), fixedCostsSatang: 1200000, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
      { member: theirs(partner), fixedCostsSatang: 0, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
    ]);
  });

  it('keeps its category after the category is hidden, but cannot move to another hidden category', async () => {
    const { api, housing, services, condo, added, fixedCosts } = await household();
    const { id } = await added();
    await api.patch(`/categories/${housing.id}`, { hidden: true });
    await api.patch(`/categories/${services.id}`, { hidden: true });

    const kept = await api.put(`/recurring-entries/${id}`, { ...condo, amount: '13000' });
    const moved = await api.put(`/recurring-entries/${id}`, { ...condo, categoryId: services.id });

    expect(kept.status).toBe(200);
    expect(moved.status).toBe(400);
    expect(moved.body.code).toBe('CATEGORY_HIDDEN');
    expect((await fixedCosts()).recurringEntries[0]).toMatchObject({ totalSatang: 1300000, category: { id: housing.id } });
  });

  it.each([
    ['an amount of zero', { amount: '0' }, 'AMOUNT_NOT_POSITIVE'],
    ['no amount', { amount: undefined }, 'AMOUNT_REQUIRED'],
    ['no title', { title: ' ' }, 'TITLE_REQUIRED'],
    ['no category', { categoryId: undefined }, 'CATEGORY_REQUIRED'],
    ['a split method that does not exist', { splitMethod: 'THIRDS' }, 'INVALID_SPLIT_METHOD'],
    ['a half of a single satang', { amount: '0.01' }, 'AMOUNT_TOO_SMALL_TO_SPLIT'],
  ])('refuses %s the way adding does, and changes nothing', async (_case, fields, code) => {
    const { api, condo, added, fixedCosts } = await household();
    const { id } = await added();
    const before = await fixedCosts();

    const reply = await api.put(`/recurring-entries/${id}`, { ...condo, ...fields });

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe(code);
    expect(await fixedCosts()).toEqual(before);
  });

  it('refuses an income category and custom shares that do not add up', async () => {
    const { api, me, partner, salary, condo, added, fixedCosts } = await household();
    const { id } = await added();
    const before = await fixedCosts();

    const income = await api.put(`/recurring-entries/${id}`, { ...condo, categoryId: salary.id });
    const shares = await api.put(`/recurring-entries/${id}`, {
      ...condo,
      splitMethod: 'CUSTOM',
      shares: [
        { memberId: me.id, amount: '7000' },
        { memberId: partner.id, amount: '4000' },
      ],
    });

    expect(income.body.code).toBe('CATEGORY_NOT_EXPENSE');
    expect(shares.body.code).toBe('SHARES_NOT_EQUAL_TOTAL');
    expect(await fixedCosts()).toEqual(before);
  });

  it('answers that a recurring entry is not found for an unknown id and for an id that is not one', async () => {
    const { api, condo } = await household();

    const unknown = await api.put(`/recurring-entries/${UNKNOWN_ID}`, condo);
    const malformed = await api.put('/recurring-entries/not-an-id', condo);

    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual({ code: 'RECURRING_ENTRY_NOT_FOUND', message: 'ไม่พบรายการประจำนี้' });
    expect(malformed.status).toBe(404);
    expect(malformed.body.code).toBe('RECURRING_ENTRY_NOT_FOUND');
  });
});

describe('หยุดรายการประจำ', () => {
  it('leaves a stopped recurring entry out of every total, and lists it after the ones still in use', async () => {
    const { api, me, partner, housing, services, added, fixedCosts } = await household();
    const condo = await added();
    clock.advanceDays(1);
    const internet = await added({ title: 'ค่าเน็ตสมมุติ', amount: '599.01', categoryId: services.id });

    const reply = await api.patch(`/recurring-entries/${condo.id}`, { stopped: true });

    expect(reply.status).toBe(200);
    expect(reply.body.recurringEntry).toEqual({
      id: condo.id,
      title: 'ค่าคอนโดสมมุติ',
      totalSatang: 1200000,
      category: { id: housing.id, name: 'ที่พัก' },
      splitMethod: 'HALF',
      frequency: 'EVERY_CYCLE',
      dueDay: null,
      dueMonth: null,
      stopped: true,
      shares: [
        { member: { id: me.id, displayName: MEMBER.displayName }, amountSatang: 600000 },
        { member: { id: partner.id, displayName: PARTNER.displayName }, amountSatang: 600000 },
      ],
    });
    const plan = await fixedCosts();
    expect(plan.household).toEqual({ fixedCostsSatang: 59901 });
    expect(plan.members).toEqual([
      { member: mine(me), fixedCostsSatang: 29951, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
      { member: theirs(partner), fixedCostsSatang: 29950, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
    ]);
    expect(plan.recurringEntries.map((recurringEntry: { id: string; stopped: boolean }) => [recurringEntry.id, recurringEntry.stopped])).toEqual([
      [internet.id, false],
      [condo.id, true],
    ]);
    expect(plan.recurringEntries[1]).toMatchObject({ totalSatang: 1200000, shares: [{ amountSatang: 600000 }, { amountSatang: 600000 }] });
  });

  it('counts a recurring entry again once it is back in use, in the order it was added', async () => {
    const { api, me, partner, services, added, fixedCosts } = await household();
    const condo = await added();
    clock.advanceDays(1);
    const internet = await added({ title: 'ค่าเน็ตสมมุติ', amount: '599.01', categoryId: services.id });
    await api.patch(`/recurring-entries/${condo.id}`, { stopped: true });

    const reply = await api.patch(`/recurring-entries/${condo.id}`, { stopped: false });

    expect(reply.status).toBe(200);
    expect(reply.body.recurringEntry).toMatchObject({ id: condo.id, stopped: false });
    const plan = await fixedCosts();
    expect(plan.household).toEqual({ fixedCostsSatang: 1259901 });
    expect(plan.members).toEqual([
      { member: mine(me), fixedCostsSatang: 629951, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
      { member: theirs(partner), fixedCostsSatang: 629950, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
    ]);
    expect(plan.recurringEntries.map((recurringEntry: { id: string }) => recurringEntry.id)).toEqual([condo.id, internet.id]);
  });

  it('lets a stopped recurring entry be edited without putting it back in use', async () => {
    const { api, condo, added, fixedCosts } = await household();
    const { id } = await added();
    await api.patch(`/recurring-entries/${id}`, { stopped: true });

    const reply = await api.put(`/recurring-entries/${id}`, { ...condo, amount: '13000' });

    expect(reply.status).toBe(200);
    const plan = await fixedCosts();
    expect(plan.household).toEqual({ fixedCostsSatang: 0 });
    expect(plan.recurringEntries[0]).toMatchObject({ totalSatang: 1300000, stopped: true });
  });

  it.each([['nothing', {}], ['a word', { stopped: 'yes' }], ['a number', { stopped: 1 }]])('refuses %s in place of stopped or not', async (_case, body) => {
    const { api, added, fixedCosts } = await household();
    const { id } = await added();

    const reply = await api.patch(`/recurring-entries/${id}`, body);

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_STOPPED', message: 'เลือกว่าจะหยุดหรือใช้รายการประจำนี้ต่อ' });
    expect((await fixedCosts()).recurringEntries[0].stopped).toBe(false);
  });

  it('answers that a recurring entry is not found for an unknown id', async () => {
    const { api } = await household();

    const reply = await api.patch(`/recurring-entries/${UNKNOWN_ID}`, { stopped: true });

    expect(reply.status).toBe(404);
    expect(reply.body.code).toBe('RECURRING_ENTRY_NOT_FOUND');
  });
});

describe('ลบรายการประจำ', () => {
  it('takes the recurring entry out of the plan and out of the totals for good', async () => {
    const { api, me, partner, services, added, fixedCosts } = await household();
    const condo = await added();
    clock.advanceDays(1);
    const internet = await added({ title: 'ค่าเน็ตสมมุติ', amount: '599.01', categoryId: services.id });

    const reply = await api.delete(`/recurring-entries/${condo.id}`);

    expect(reply.status).toBe(204);
    const plan = await fixedCosts();
    expect(plan.household).toEqual({ fixedCostsSatang: 59901 });
    expect(plan.members).toEqual([
      { member: mine(me), fixedCostsSatang: 29951, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
      { member: theirs(partner), fixedCostsSatang: 29950, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
    ]);
    expect(plan.recurringEntries.map((recurringEntry: { id: string }) => recurringEntry.id)).toEqual([internet.id]);
  });

  it('lets a member delete a recurring entry the other member added, and one that is stopped', async () => {
    const { api, partnerApi, added, fixedCosts } = await household();
    const { id } = await added();
    await api.patch(`/recurring-entries/${id}`, { stopped: true });

    const reply = await partnerApi.delete(`/recurring-entries/${id}`);

    expect(reply.status).toBe(204);
    expect((await fixedCosts()).recurringEntries).toEqual([]);
  });

  it('frees its category to be deleted', async () => {
    const { api, housing, added } = await household();
    const { id } = await added();
    await api.delete(`/recurring-entries/${id}`);

    const reply = await api.delete(`/categories/${housing.id}`);

    expect(reply.status).toBe(204);
  });

  it('answers that a recurring entry is not found once it is deleted, and for an id that is not one', async () => {
    const { api, condo, added } = await household();
    const { id } = await added();
    await api.delete(`/recurring-entries/${id}`);

    const again = await api.delete(`/recurring-entries/${id}`);
    const edited = await api.put(`/recurring-entries/${id}`, condo);
    const malformed = await api.delete('/recurring-entries/not-an-id');

    expect(again.status).toBe(404);
    expect(again.body).toEqual({ code: 'RECURRING_ENTRY_NOT_FOUND', message: 'ไม่พบรายการประจำนี้' });
    expect(edited.body.code).toBe('RECURRING_ENTRY_NOT_FOUND');
    expect(malformed.body.code).toBe('RECURRING_ENTRY_NOT_FOUND');
  });
});

describe('รายการประจำที่ถูกลบระหว่างที่อีกคนแก้หรือหยุด', () => {
  it('answers not found instead of failing when an edit, a stop and a delete arrive together', async () => {
    const { api, partnerApi, condo, added, fixedCosts } = await household();
    const recurringEntries = await Promise.all(Array.from({ length: 12 }, (_, index) => added({ title: `เพิ่มซ้ำ ${index}` })));

    const replies = await Promise.all(
      recurringEntries.flatMap(({ id }) => [
        api.put(`/recurring-entries/${id}`, { ...condo, amount: '13000' }),
        api.patch(`/recurring-entries/${id}`, { stopped: true }),
        partnerApi.delete(`/recurring-entries/${id}`),
      ]),
    );

    expect(replies.map((reply) => reply.status).filter((status) => ![200, 204, 404].includes(status))).toEqual([]);
    expect((await fixedCosts()).recurringEntries).toEqual([]);
  });
});

describe('สองคนแก้รายการประจำเดียวกันพร้อมกัน', () => {
  it('applies the edits one after the other and leaves shares that add up to the total amount', async () => {
    const { api, partnerApi, condo, added, fixedCosts } = await household();
    const { id } = await added();

    const replies = await Promise.all(
      Array.from({ length: 8 }, (_, round) => (round % 2 === 0 ? api : partnerApi).put(`/recurring-entries/${id}`, { ...condo, amount: `${100 + round}.01` })),
    );

    expect(replies.map((reply) => reply.status)).toEqual(Array.from({ length: 8 }, () => 200));
    const [after] = (await fixedCosts()).recurringEntries as { totalSatang: number; shares: { amountSatang: number }[] }[];
    expect(after.shares).toHaveLength(2);
    expect(after.shares[0].amountSatang + after.shares[1].amountSatang).toBe(after.totalSatang);
  });
});

describe('คนที่ยังไม่เข้าระบบ', () => {
  it('cannot edit, stop or delete a recurring entry', async () => {
    const { condo, added, fixedCosts } = await household();
    const { id } = await added();
    const before = await fixedCosts();
    const stranger = client(t.baseUrl);

    const edited = await stranger.put(`/recurring-entries/${id}`, { ...condo, amount: '1' });
    const stopped = await stranger.patch(`/recurring-entries/${id}`, { stopped: true });
    const deleted = await stranger.delete(`/recurring-entries/${id}`);

    expect([edited.status, stopped.status, deleted.status]).toEqual([401, 401, 401]);
    expect(await fixedCosts()).toEqual(before);
  });
});
