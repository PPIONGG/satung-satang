import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { householdOfTwo, MEMBER, PARTNER } from './fixtures';
import { resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const ADDED_AT = new Date('2026-12-07T05:00:00.000Z');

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
  const services = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'ค่าบริการ', sortOrder: 0 } });
  const fields = (given: Record<string, unknown>) => ({ title: 'ค่าสมาชิกสมมุติ', amount: '1790', categoryId: services.id, ...given });
  const add = (given: Record<string, unknown>) => api.post('/recurring-entries', fields(given));
  const added = async (given: Record<string, unknown>) => {
    const reply = await add(given);
    expect(reply.status).toBe(201);
    clock.advanceDays(1);
    return reply.body.recurringEntry as { id: string };
  };
  const fixedCosts = async () => (await api.get('/fixed-costs')).body;
  return { api, me, partner, services, fields, add, added, fixedCosts };
}

const mine = (me: { id: string }) => ({ id: me.id, displayName: MEMBER.displayName, slot: 1 });
const theirs = (partner: { id: string }) => ({ id: partner.id, displayName: PARTNER.displayName, slot: 2 });

describe('รายการประจำรายปี', () => {
  it('answers with the frequency and keeps the amount of the whole year as the total amount', async () => {
    const { me, add } = await household();

    const reply = await add({ frequency: 'YEARLY', amount: '1200' });

    expect(reply.status).toBe(201);
    expect(reply.body.recurringEntry).toMatchObject({
      totalSatang: 120000,
      frequency: 'YEARLY',
      dueDay: null,
      dueMonth: null,
      shares: [{ member: { id: me.id, displayName: MEMBER.displayName }, amountSatang: 120000 }],
    });
  });

  it('counts a twelfth of the year in each cycle when the year divides evenly', async () => {
    const { me, partner, add, fixedCosts } = await household();
    await add({ frequency: 'YEARLY', amount: '1200' });

    const plan = await fixedCosts();

    expect(plan.household).toEqual({ fixedCostsSatang: 10000 });
    expect(plan.members).toEqual([
      { member: mine(me), fixedCostsSatang: 10000, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
      { member: theirs(partner), fixedCostsSatang: 0, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
    ]);
    expect(plan.recurringEntries[0]).toMatchObject({
      totalSatang: 120000,
      perCycleSatang: 10000,
      frequency: 'YEARLY',
      shares: [{ member: mine(me), amountSatang: 120000, perCycleSatang: 10000 }],
    });
  });

  it('rounds a twelfth of one member’s year to the satang', async () => {
    const { me, add, fixedCosts } = await household();
    await add({ frequency: 'YEARLY', amount: '1790', splitMethod: 'SOLO', soloMemberId: me.id });

    const plan = await fixedCosts();

    expect(plan.household).toEqual({ fixedCostsSatang: 14917 });
    expect(plan.recurringEntries[0]).toMatchObject({ totalSatang: 179000, perCycleSatang: 14917 });
  });

  it('halves the year first, then takes a twelfth of each half, so the cycle is the sum of the two', async () => {
    const { me, partner, add, fixedCosts } = await household();
    await add({ frequency: 'YEARLY', amount: '1790.01', splitMethod: 'HALF' });

    const plan = await fixedCosts();

    expect(plan.recurringEntries[0]).toMatchObject({
      totalSatang: 179001,
      perCycleSatang: 14916,
      shares: [
        { member: mine(me), amountSatang: 89501, perCycleSatang: 7458 },
        { member: theirs(partner), amountSatang: 89500, perCycleSatang: 7458 },
      ],
    });
    expect(plan.members).toEqual([
      { member: mine(me), fixedCostsSatang: 7458, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
      { member: theirs(partner), fixedCostsSatang: 7458, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
    ]);
    expect(plan.household).toEqual({ fixedCostsSatang: 14916 });
  });

  it('takes a twelfth of each custom share, rounding half a satang up', async () => {
    const { me, partner, add, fixedCosts } = await household();
    await add({
      frequency: 'YEARLY',
      amount: '1000',
      splitMethod: 'CUSTOM',
      shares: [
        { memberId: me.id, amount: '700.06' },
        { memberId: partner.id, amount: '299.94' },
      ],
    });

    const plan = await fixedCosts();

    expect(plan.recurringEntries[0]).toMatchObject({
      totalSatang: 100000,
      perCycleSatang: 8334,
      shares: [
        { member: mine(me), amountSatang: 70006, perCycleSatang: 5834 },
        { member: theirs(partner), amountSatang: 29994, perCycleSatang: 2500 },
      ],
    });
    expect(plan.household).toEqual({ fixedCostsSatang: 8334 });
  });

  it('adds yearly and every-cycle recurring entries together, and the household is the sum of the members', async () => {
    const { me, partner, add, fixedCosts } = await household();
    await add({ title: 'ค่าคอนโดสมมุติ', amount: '12000', splitMethod: 'HALF' });
    await add({ frequency: 'YEARLY', amount: '1790.01', splitMethod: 'HALF' });
    await add({ frequency: 'YEARLY', amount: '1790', splitMethod: 'SOLO', soloMemberId: partner.id });

    const plan = await fixedCosts();

    expect(plan.members).toEqual([
      { member: mine(me), fixedCostsSatang: 600000 + 7458, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
      { member: theirs(partner), fixedCostsSatang: 600000 + 7458 + 14917, recurringIncomeSatang: 0, plannedLeftoverSatang: null },
    ]);
    expect(plan.household).toEqual({ fixedCostsSatang: 1200000 + 14916 + 14917 });
  });

  it('counts the whole amount of an every-cycle recurring entry, which is the frequency when none is sent', async () => {
    const { me, add, fixedCosts } = await household();
    const reply = await add({ amount: '1790' });

    const plan = await fixedCosts();

    expect(reply.body.recurringEntry.frequency).toBe('EVERY_CYCLE');
    expect(plan.recurringEntries[0]).toMatchObject({
      frequency: 'EVERY_CYCLE',
      totalSatang: 179000,
      perCycleSatang: 179000,
      shares: [{ member: mine(me), amountSatang: 179000, perCycleSatang: 179000 }],
    });
  });

  it('leaves a stopped yearly recurring entry out of the totals', async () => {
    const { api, added, fixedCosts } = await household();
    const { id } = await added({ frequency: 'YEARLY', amount: '1200' });

    await api.patch(`/recurring-entries/${id}`, { stopped: true });

    expect((await fixedCosts()).household).toEqual({ fixedCostsSatang: 0 });
  });

  it('follows an edit from every cycle to yearly, and back to every cycle when the edit sends no frequency', async () => {
    const { api, fields, added, fixedCosts } = await household();
    const { id } = await added({ amount: '1200' });

    const yearly = await api.put(`/recurring-entries/${id}`, fields({ amount: '1200', frequency: 'YEARLY' }));
    const afterYearly = (await fixedCosts()).household;
    const everyCycle = await api.put(`/recurring-entries/${id}`, fields({ amount: '1200' }));

    expect(yearly.body.recurringEntry.frequency).toBe('YEARLY');
    expect(afterYearly).toEqual({ fixedCostsSatang: 10000 });
    expect(everyCycle.body.recurringEntry.frequency).toBe('EVERY_CYCLE');
    expect((await fixedCosts()).household).toEqual({ fixedCostsSatang: 120000 });
  });

  it.each([['QUARTERLY'], ['yearly'], [12], [null]])('refuses %s as a frequency and stores nothing', async (frequency) => {
    const { add, fixedCosts } = await household();

    const reply = await add({ frequency });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_FREQUENCY', message: 'เลือกความถี่เป็นทุกรอบบัญชีหรือรายปี' });
    expect((await fixedCosts()).recurringEntries).toEqual([]);
  });
});

describe('วันครบกำหนด', () => {
  it('keeps the due day of an every-cycle recurring entry, and the due day and month of a yearly one', async () => {
    const { add, fixedCosts } = await household();

    const everyCycle = await add({ title: 'ค่าเน็ตสมมุติ', dueDay: 5 });
    const yearly = await add({ frequency: 'YEARLY', dueDay: 29, dueMonth: 2 });

    expect(everyCycle.body.recurringEntry).toMatchObject({ dueDay: 5, dueMonth: null });
    expect(yearly.body.recurringEntry).toMatchObject({ dueDay: 29, dueMonth: 2 });
    expect((await fixedCosts()).recurringEntries).toMatchObject([
      { title: 'ค่าเน็ตสมมุติ', dueDay: 5, dueMonth: null },
      { title: 'ค่าสมาชิกสมมุติ', dueDay: 29, dueMonth: 2 },
    ]);
  });

  it('lets a recurring entry have no due day, sent as nothing or as null', async () => {
    const { add } = await household();

    const nothing = await add({});
    const asNull = await add({ frequency: 'YEARLY', dueDay: null, dueMonth: null });

    expect(nothing.status).toBe(201);
    expect(nothing.body.recurringEntry).toMatchObject({ dueDay: null, dueMonth: null });
    expect(asNull.status).toBe(201);
    expect(asNull.body.recurringEntry).toMatchObject({ dueDay: null, dueMonth: null });
  });

  it('takes the first and the last day of a month, and a yearly due day without a month', async () => {
    const { add } = await household();

    expect((await add({ dueDay: 1 })).status).toBe(201);
    expect((await add({ dueDay: 31 })).status).toBe(201);
    expect((await add({ frequency: 'YEARLY', dueDay: 31, dueMonth: 1 })).status).toBe(201);
    expect((await add({ frequency: 'YEARLY', dueDay: 30, dueMonth: 12 })).status).toBe(201);
    expect((await add({ frequency: 'YEARLY', dueDay: 15 })).body.recurringEntry).toMatchObject({ dueDay: 15, dueMonth: null });
  });

  it.each([[0], [32], [-1], [1.5], ['5'], [true]])('refuses %s as a due day', async (dueDay) => {
    const { add, fixedCosts } = await household();

    const reply = await add({ dueDay });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_DUE_DAY', message: 'วันครบกำหนดต้องเป็นวันที่ 1 ถึง 31' });
    expect((await fixedCosts()).recurringEntries).toEqual([]);
  });

  it.each([[0], [13], [2.5], ['3']])('refuses %s as the due month of a yearly recurring entry', async (dueMonth) => {
    const { add, fixedCosts } = await household();

    const reply = await add({ frequency: 'YEARLY', dueDay: 5, dueMonth });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_DUE_MONTH', message: 'เดือนครบกำหนดต้องเป็นเดือน 1 ถึง 12' });
    expect((await fixedCosts()).recurringEntries).toEqual([]);
  });

  it('refuses a due month on an every-cycle recurring entry', async () => {
    const { add, fixedCosts } = await household();

    const reply = await add({ dueDay: 5, dueMonth: 3 });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'DUE_MONTH_NOT_ALLOWED', message: 'รายการประจำทุกรอบบัญชีไม่มีเดือนครบกำหนด' });
    expect((await fixedCosts()).recurringEntries).toEqual([]);
  });

  it('refuses a due month without a due day', async () => {
    const { add } = await household();

    const reply = await add({ frequency: 'YEARLY', dueMonth: 3 });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'DUE_DAY_REQUIRED', message: 'ใส่วันครบกำหนดก่อนเลือกเดือน' });
  });

  it.each([
    [30, 2],
    [31, 4],
    [31, 11],
  ])('refuses day %i of month %i, which that month never has', async (dueDay, dueMonth) => {
    const { add } = await household();

    const reply = await add({ frequency: 'YEARLY', dueDay, dueMonth });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'DUE_DAY_NOT_IN_MONTH', message: 'เดือนนี้ไม่มีวันที่นี้' });
  });

  it('replaces the due day and month on edit, and clears them when the edit sends none', async () => {
    const { api, fields, added, fixedCosts } = await household();
    const { id } = await added({ frequency: 'YEARLY', dueDay: 5, dueMonth: 3 });

    const moved = await api.put(`/recurring-entries/${id}`, fields({ frequency: 'YEARLY', dueDay: 20, dueMonth: 11 }));
    const afterMove = (await fixedCosts()).recurringEntries[0];
    const cleared = await api.put(`/recurring-entries/${id}`, fields({ frequency: 'YEARLY' }));
    const refused = await api.put(`/recurring-entries/${id}`, fields({ dueDay: 40 }));

    expect(moved.status).toBe(200);
    expect(afterMove).toMatchObject({ dueDay: 20, dueMonth: 11 });
    expect(cleared.body.recurringEntry).toMatchObject({ dueDay: null, dueMonth: null });
    expect(refused.body.code).toBe('INVALID_DUE_DAY');
  });
});

describe('ลำดับของรายการประจำ', () => {
  const titlesOf = (plan: { recurringEntries: { title: string }[] }) => plan.recurringEntries.map((recurringEntry) => recurringEntry.title);

  it('lists those due every month by day, then those due once a year by month and day, then those with no due day', async () => {
    const { added, fixedCosts } = await household();
    await added({ title: 'ไม่มีวันครบกำหนด ก่อน' });
    await added({ title: 'ทุกรอบ วันที่ 25', dueDay: 25 });
    await added({ title: 'รายปี 1 มี.ค.', frequency: 'YEARLY', dueDay: 1, dueMonth: 3 });
    await added({ title: 'ทุกรอบ วันที่ 5', dueDay: 5 });
    await added({ title: 'รายปี 20 ม.ค.', frequency: 'YEARLY', dueDay: 20, dueMonth: 1 });
    await added({ title: 'รายปี วันที่ 10 ไม่มีเดือน', frequency: 'YEARLY', dueDay: 10 });
    await added({ title: 'รายปี 2 มี.ค.', frequency: 'YEARLY', dueDay: 2, dueMonth: 3 });
    await added({ title: 'ไม่มีวันครบกำหนด หลัง', frequency: 'YEARLY' });

    expect(titlesOf(await fixedCosts())).toEqual([
      'ทุกรอบ วันที่ 5',
      'รายปี วันที่ 10 ไม่มีเดือน',
      'ทุกรอบ วันที่ 25',
      'รายปี 20 ม.ค.',
      'รายปี 1 มี.ค.',
      'รายปี 2 มี.ค.',
      'ไม่มีวันครบกำหนด ก่อน',
      'ไม่มีวันครบกำหนด หลัง',
    ]);
  });

  it('keeps recurring entries due on the same day in the order they were added', async () => {
    const { added, fixedCosts } = await household();
    await added({ title: 'วันที่ 5 เพิ่มก่อน', dueDay: 5 });
    await added({ title: 'วันที่ 1', dueDay: 1 });
    await added({ title: 'วันที่ 5 เพิ่มหลัง', dueDay: 5 });

    expect(titlesOf(await fixedCosts())).toEqual(['วันที่ 1', 'วันที่ 5 เพิ่มก่อน', 'วันที่ 5 เพิ่มหลัง']);
  });

  it('still lists stopped recurring entries last, in the same order among themselves', async () => {
    const { api, added, fixedCosts } = await household();
    const late = await added({ title: 'หยุดแล้ว วันที่ 20', dueDay: 20 });
    const undated = await added({ title: 'หยุดแล้ว ไม่มีวันครบกำหนด' });
    const early = await added({ title: 'หยุดแล้ว วันที่ 2', dueDay: 2 });
    await added({ title: 'ยังใช้ ไม่มีวันครบกำหนด' });
    await added({ title: 'ยังใช้ วันที่ 28', dueDay: 28 });
    for (const { id } of [late, undated, early]) await api.patch(`/recurring-entries/${id}`, { stopped: true });

    expect(titlesOf(await fixedCosts())).toEqual([
      'ยังใช้ วันที่ 28',
      'ยังใช้ ไม่มีวันครบกำหนด',
      'หยุดแล้ว วันที่ 2',
      'หยุดแล้ว วันที่ 20',
      'หยุดแล้ว ไม่มีวันครบกำหนด',
    ]);
  });
});
