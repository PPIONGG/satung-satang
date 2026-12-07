import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { householdOfTwo, loggedInAs, loggedInClient, MEMBER, PARTNER } from './fixtures';
import { client, resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const SEVENTH_OF_DECEMBER_IN_BANGKOK = new Date('2026-12-07T05:00:00.000Z');

const clock = new TestClock(SEVENTH_OF_DECEMBER_IN_BANGKOK);

let t: TestApp;

beforeAll(async () => {
  t = await startTestApp({ clock });
});
afterAll(() => t.close());
beforeEach(async () => {
  await resetDatabase(t.db);
  clock.set(SEVENTH_OF_DECEMBER_IN_BANGKOK);
});

async function household() {
  const { api, me, partner } = await householdOfTwo(t);
  const housing = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'ที่พัก', sortOrder: 0 } });
  const services = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'ค่าบริการ', sortOrder: 1 } });
  const salary = await t.db.category.create({ data: { kind: 'INCOME', name: 'เงินเดือน', sortOrder: 0 } });
  const add = (fields: Record<string, unknown>) =>
    api.post('/recurring-entries', { title: 'ค่าคอนโดสมมุติ', amount: '12000', categoryId: housing.id, ...fields });
  const fixedCosts = async () => (await api.get('/fixed-costs')).body;
  return { api, me, partner, housing, services, salary, add, fixedCosts };
}

const mine = (me: { id: string }) => ({ id: me.id, displayName: MEMBER.displayName, slot: 1 });
const theirs = (partner: { id: string }) => ({ id: partner.id, displayName: PARTNER.displayName, slot: 2 });

describe('หน้าค่าใช้จ่ายคงที่ที่ยังไม่มีรายการประจำ', () => {
  it('shows a plan of nothing for the household and for each member', async () => {
    const { me, partner, fixedCosts } = await household();

    expect(await fixedCosts()).toEqual({
      household: { fixedCostsSatang: 0 },
      members: [
        { member: mine(me), fixedCostsSatang: 0 },
        { member: theirs(partner), fixedCostsSatang: 0 },
      ],
      recurringEntries: [],
    });
  });
});

describe('สร้างรายการประจำแบบรายจ่าย', () => {
  it('answers with the recurring entry and its shares', async () => {
    const { me, partner, housing, add } = await household();

    const reply = await add({ title: '  ค่าคอนโดสมมุติ  ', amount: '12000.50', splitMethod: 'HALF' });

    expect(reply.status).toBe(201);
    expect(reply.body.recurringEntry).toEqual({
      id: expect.any(String),
      title: 'ค่าคอนโดสมมุติ',
      totalSatang: 1200050,
      category: { id: housing.id, name: 'ที่พัก' },
      splitMethod: 'HALF',
      frequency: 'EVERY_CYCLE',
      dueDay: null,
      dueMonth: null,
      stopped: false,
      shares: [
        { member: { id: me.id, displayName: MEMBER.displayName }, amountSatang: 600025 },
        { member: { id: partner.id, displayName: PARTNER.displayName }, amountSatang: 600025 },
      ],
    });
  });

  it('counts a recurring entry of one member alone as that member’s fixed costs only', async () => {
    const { me, partner, housing, add, fixedCosts } = await household();

    const reply = await add({ splitMethod: 'SOLO', soloMemberId: partner.id });

    expect(reply.status).toBe(201);
    expect(await fixedCosts()).toEqual({
      household: { fixedCostsSatang: 1200000 },
      members: [
        { member: mine(me), fixedCostsSatang: 0 },
        { member: theirs(partner), fixedCostsSatang: 1200000 },
      ],
      recurringEntries: [
        {
          id: reply.body.recurringEntry.id,
          title: 'ค่าคอนโดสมมุติ',
          totalSatang: 1200000,
          category: { id: housing.id, name: 'ที่พัก' },
          splitMethod: 'SOLO',
          frequency: 'EVERY_CYCLE',
          dueDay: null,
          dueMonth: null,
          perCycleSatang: 1200000,
          stopped: false,
          createdBy: { id: me.id, displayName: MEMBER.displayName },
          shares: [{ member: theirs(partner), amountSatang: 1200000, perCycleSatang: 1200000 }],
        },
      ],
    });
  });

  it('makes the member who adds it the only one sharing it when no split method is sent', async () => {
    const { me, partner, add, fixedCosts } = await household();

    const reply = await add({});

    expect(reply.status).toBe(201);
    expect(reply.body.recurringEntry.splitMethod).toBe('SOLO');
    const plan = await fixedCosts();
    expect(plan.members).toEqual([
      { member: mine(me), fixedCostsSatang: 1200000 },
      { member: theirs(partner), fixedCostsSatang: 0 },
    ]);
  });

  it('halves a recurring entry and gives the odd satang to the member who added it', async () => {
    const { me, partner, add, fixedCosts } = await household();

    await add({ title: 'ค่าเน็ตสมมุติ', amount: '599.01', splitMethod: 'HALF' });

    const plan = await fixedCosts();
    expect(plan.household).toEqual({ fixedCostsSatang: 59901 });
    expect(plan.members).toEqual([
      { member: mine(me), fixedCostsSatang: 29951 },
      { member: theirs(partner), fixedCostsSatang: 29950 },
    ]);
    expect(plan.recurringEntries[0].shares).toEqual([
      { member: mine(me), amountSatang: 29951, perCycleSatang: 29951 },
      { member: theirs(partner), amountSatang: 29950, perCycleSatang: 29950 },
    ]);
  });

  it('gives the odd satang to the other member when that member adds the recurring entry', async () => {
    const { me, partner, housing, fixedCosts } = await household();
    const partnerApi = await loggedInAs(t, PARTNER);

    const reply = await partnerApi.post('/recurring-entries', {
      title: 'ค่าเน็ตสมมุติ',
      amount: '599.01',
      categoryId: housing.id,
      splitMethod: 'HALF',
    });

    expect(reply.status).toBe(201);
    expect((await fixedCosts()).members).toEqual([
      { member: mine(me), fixedCostsSatang: 29950 },
      { member: theirs(partner), fixedCostsSatang: 29951 },
    ]);
  });

  it('uses the shares the member sets for a custom split', async () => {
    const { me, partner, add, fixedCosts } = await household();

    const reply = await add({
      amount: '1000',
      splitMethod: 'CUSTOM',
      shares: [
        { memberId: me.id, amount: '700' },
        { memberId: partner.id, amount: '300' },
      ],
    });

    expect(reply.status).toBe(201);
    const plan = await fixedCosts();
    expect(plan.household).toEqual({ fixedCostsSatang: 100000 });
    expect(plan.members).toEqual([
      { member: mine(me), fixedCostsSatang: 70000 },
      { member: theirs(partner), fixedCostsSatang: 30000 },
    ]);
  });

  it('adds up every recurring entry, for the household and for each member', async () => {
    const { me, partner, services, add, fixedCosts } = await household();
    await add({ title: 'ค่าคอนโดสมมุติ', amount: '12000', splitMethod: 'HALF' });
    await add({ title: 'ค่าเน็ตสมมุติ', amount: '599.01', categoryId: services.id, splitMethod: 'HALF' });
    await add({ title: 'ค่าฟิตเนสสมมุติ', amount: '1500', categoryId: services.id, splitMethod: 'SOLO', soloMemberId: partner.id });
    await add({
      title: 'ค่าน้ำค่าไฟสมมุติ',
      amount: '2000',
      splitMethod: 'CUSTOM',
      shares: [
        { memberId: me.id, amount: '1250.25' },
        { memberId: partner.id, amount: '749.75' },
      ],
    });

    const plan = await fixedCosts();

    expect(plan.members).toEqual([
      { member: mine(me), fixedCostsSatang: 600000 + 29951 + 125025 },
      { member: theirs(partner), fixedCostsSatang: 600000 + 29950 + 150000 + 74975 },
    ]);
    expect(plan.household).toEqual({ fixedCostsSatang: 1200000 + 59901 + 150000 + 200000 });
  });

  it('lists recurring entries in the order they were added', async () => {
    const { services, add, fixedCosts } = await household();
    await add({ title: 'ค่าคอนโดสมมุติ' });
    clock.advanceDays(1);
    await add({ title: 'ค่าเน็ตสมมุติ', categoryId: services.id });
    clock.advanceDays(1);
    await add({ title: 'ค่าจอดรถสมมุติ' });

    const plan = await fixedCosts();

    expect(plan.recurringEntries.map((recurringEntry: { title: string }) => recurringEntry.title)).toEqual(['ค่าคอนโดสมมุติ', 'ค่าเน็ตสมมุติ', 'ค่าจอดรถสมมุติ']);
  });

  it('creates no entry, so the cycle shows no expense', async () => {
    const { api, add } = await household();

    await add({ splitMethod: 'HALF' });

    expect((await api.get('/entries')).body.entries).toEqual([]);
    expect((await api.get('/cycle-summary')).body).toMatchObject({ expenseSatang: 0, entryCount: 0 });
  });

  it('keeps a recurring entry in the plan after its category is hidden', async () => {
    const { api, housing, add, fixedCosts } = await household();
    await add({});

    const hidden = await api.patch(`/categories/${housing.id}`, { hidden: true });

    expect(hidden.status).toBe(200);
    expect((await fixedCosts()).household).toEqual({ fixedCostsSatang: 1200000 });
  });

  it('keeps the category of a recurring entry from being deleted', async () => {
    const { api, housing, add, fixedCosts } = await household();
    await add({});

    const reply = await api.delete(`/categories/${housing.id}`);

    expect(reply.status).toBe(409);
    expect(reply.body).toEqual({ code: 'CATEGORY_HAS_RECURRING_ENTRIES', message: 'ลบไม่ได้ เพราะหมวดนี้มีรายการประจำ ให้ซ่อนหมวดแทน' });
    expect((await fixedCosts()).recurringEntries).toHaveLength(1);
  });

  it('lets a category that no recurring entry uses be deleted', async () => {
    const { api, services, add } = await household();
    await add({});

    const reply = await api.delete(`/categories/${services.id}`);

    expect(reply.status).toBe(204);
  });
});

describe('สมาชิกที่เข้าระบบขึ้นก่อน', () => {
  it('lists the member who is looking first, in the totals and in the shares', async () => {
    const { me, partner, add } = await household();
    await add({ amount: '599.01', splitMethod: 'HALF' });
    const partnerApi = await loggedInAs(t, PARTNER);

    const plan = (await partnerApi.get('/fixed-costs')).body;

    expect(plan.members).toEqual([
      { member: theirs(partner), fixedCostsSatang: 29950 },
      { member: mine(me), fixedCostsSatang: 29951 },
    ]);
    expect(plan.recurringEntries[0].shares).toEqual([
      { member: theirs(partner), amountSatang: 29950, perCycleSatang: 29950 },
      { member: mine(me), amountSatang: 29951, perCycleSatang: 29951 },
    ]);
  });
});

describe('รายการประจำที่ถูกปฏิเสธ', () => {
  it.each([
    ['an amount of zero', { amount: '0' }, 'AMOUNT_NOT_POSITIVE'],
    ['a negative amount', { amount: '-500' }, 'AMOUNT_NOT_POSITIVE'],
    ['no amount', { amount: undefined }, 'AMOUNT_REQUIRED'],
    ['an amount that is not money', { amount: 'หมื่นสอง' }, 'INVALID_AMOUNT'],
    ['no title', { title: '   ' }, 'TITLE_REQUIRED'],
    ['a title longer than 100 characters', { title: 'ก'.repeat(101) }, 'TITLE_TOO_LONG'],
    ['no category', { categoryId: undefined }, 'CATEGORY_REQUIRED'],
    ['a category that does not exist', { categoryId: '11111111-1111-4111-8111-111111111111' }, 'CATEGORY_NOT_FOUND'],
    ['a split method that does not exist', { splitMethod: 'THIRDS' }, 'INVALID_SPLIT_METHOD'],
    ['a half of a single satang', { amount: '0.01', splitMethod: 'HALF' }, 'AMOUNT_TOO_SMALL_TO_SPLIT'],
    ['a member outside the household', { splitMethod: 'SOLO', soloMemberId: '11111111-1111-4111-8111-111111111111' }, 'MEMBER_NOT_FOUND'],
  ])('refuses %s and stores nothing', async (_case, fields, code) => {
    const { add, fixedCosts } = await household();

    const reply = await add(fields);

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe(code);
    expect((await fixedCosts()).recurringEntries).toEqual([]);
  });

  it('refuses an income category', async () => {
    const { salary, add, fixedCosts } = await household();

    const reply = await add({ categoryId: salary.id });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'CATEGORY_NOT_EXPENSE', message: 'เลือกหมวดของรายจ่าย' });
    expect((await fixedCosts()).recurringEntries).toEqual([]);
  });

  it('refuses a hidden category', async () => {
    const { api, housing, add, fixedCosts } = await household();
    await api.patch(`/categories/${housing.id}`, { hidden: true });

    const reply = await add({});

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe('CATEGORY_HIDDEN');
    expect((await fixedCosts()).recurringEntries).toEqual([]);
  });

  it('refuses custom shares that do not add up to the total amount', async () => {
    const { me, partner, add, fixedCosts } = await household();

    const reply = await add({
      amount: '1000',
      splitMethod: 'CUSTOM',
      shares: [
        { memberId: me.id, amount: '700' },
        { memberId: partner.id, amount: '200' },
      ],
    });

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe('SHARES_NOT_EQUAL_TOTAL');
    expect((await fixedCosts()).recurringEntries).toEqual([]);
  });

  it('refuses to halve while the household has only one member', async () => {
    const api = await loggedInClient(t);
    const housing = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'ที่พัก', sortOrder: 0 } });

    const reply = await api.post('/recurring-entries', { title: 'ค่าคอนโดสมมุติ', amount: '12000', categoryId: housing.id, splitMethod: 'HALF' });

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe('SPLIT_NEEDS_TWO_MEMBERS');
  });
});

describe('คนที่ยังไม่เข้าระบบ', () => {
  it('cannot read the fixed costs or add a recurring entry', async () => {
    const { housing, fixedCosts } = await household();
    const stranger = client(t.baseUrl);

    const read = await stranger.get('/fixed-costs');
    const added = await stranger.post('/recurring-entries', { title: 'ค่าคอนโดสมมุติ', amount: '12000', categoryId: housing.id });

    expect(read.status).toBe(401);
    expect(added.status).toBe(401);
    expect((await fixedCosts()).recurringEntries).toEqual([]);
  });
});
