import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { householdOfTwo, MEMBER } from './fixtures';
import { resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const NOON_IN_BANGKOK = new Date('2026-12-02T05:00:00.000Z');
const NOT_EXPENSE_TYPES = ['INCOME', 'LOAN_OUT', 'LOAN_REPAYMENT'] as const;

const clock = new TestClock(NOON_IN_BANGKOK);
let t: TestApp;

beforeAll(async () => {
  t = await startTestApp({ clock });
});
afterAll(() => t.close());
beforeEach(() => resetDatabase(t.db));

async function household() {
  const { api, me, partner } = await householdOfTwo(t);
  const salary = await t.db.category.create({ data: { kind: 'INCOME', name: 'เงินเดือน', sortOrder: 0 } });
  const travel = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'เดินทาง', sortOrder: 0 } });
  const record = (type: unknown, fields: Record<string, unknown> = {}) =>
    api.post('/entries', {
      type,
      amount: '500',
      title: 'รายการทดสอบ',
      ...(type === 'INCOME' ? { categoryId: salary.id } : {}),
      ...fields,
    });
  return { api, me, partner, salary, travel, record };
}

describe('รายรับ', () => {
  it('records income of the member who recorded it, under an income category', async () => {
    const { api, me, salary, record } = await household();

    const reply = await record('INCOME', { amount: '32000', title: 'เงินเดือนธันวาคม' });

    expect(reply.status).toBe(201);
    expect(reply.body.entry).toMatchObject({
      type: 'INCOME',
      title: 'เงินเดือนธันวาคม',
      totalSatang: 3200000,
      date: '2026-12-02',
      category: { id: salary.id, name: 'เงินเดือน' },
      owner: { id: me.id, displayName: MEMBER.displayName },
      splitMethod: null,
      shares: [],
      mealKind: null,
    });
    expect((await api.get('/entries')).body.entries[0].type).toBe('INCOME');
  });
});

describe('ให้ยืมและรับคืน', () => {
  it.each(['LOAN_OUT', 'LOAN_REPAYMENT'])('records a %s entry of the member who recorded it, with no category', async (type) => {
    const { api, me, record } = await household();

    const reply = await record(type, { amount: '1500.50', title: 'เพื่อนร่วมงาน' });

    expect((await api.get('/entries')).body.entries.map((entry: { type: string }) => entry.type)).toEqual([type]);

    expect(reply.status).toBe(201);
    expect(reply.body.entry).toMatchObject({
      type,
      totalSatang: 150050,
      category: null,
      owner: { id: me.id, displayName: MEMBER.displayName },
      splitMethod: null,
      shares: [],
    });
  });
});

describe('ประเภทรายการ', () => {
  it.each(['income', 'TRANSFER', 5, null, ''])('refuses %j as an entry type it does not know', async (type) => {
    const { api, record } = await household();

    const reply = await record(type);

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_ENTRY_TYPE', message: 'ไม่รู้จักประเภทรายการนี้' });
    expect((await api.get('/entries')).body.entries).toEqual([]);
  });

  it('records an expense when the type says so, belonging to members through shares only', async () => {
    const { me, travel, record } = await household();

    const reply = await record('EXPENSE', { categoryId: travel.id });

    expect(reply.status).toBe(201);
    expect(reply.body.entry).toMatchObject({
      type: 'EXPENSE',
      owner: null,
      splitMethod: 'SOLO',
      shares: [{ member: { id: me.id, displayName: MEMBER.displayName }, amountSatang: 50000 }],
    });
  });
});

describe('รายการที่ไม่ใช่รายจ่ายไม่มีการแบ่ง', () => {
  const splitFields: [string, (partnerId: string) => Record<string, unknown>][] = [
    ['a split method', () => ({ splitMethod: 'SOLO' })],
    ['an empty split method', () => ({ splitMethod: null })],
    ['shares', (partnerId) => ({ shares: [{ memberId: partnerId, amount: '500' }] })],
    ['another member to belong to', (partnerId) => ({ soloMemberId: partnerId })],
  ];

  it.each(NOT_EXPENSE_TYPES.flatMap((type) => splitFields.map(([sent, fieldsOf]) => [type, sent, fieldsOf] as const)))(
    'refuses a %s entry sent with %s',
    async (type, _sent, fieldsOf) => {
      const { api, partner, record } = await household();

      const reply = await record(type, fieldsOf(partner.id));

      expect(reply.status).toBe(400);
      expect(reply.body).toEqual({ code: 'SPLIT_NOT_ALLOWED', message: 'แบ่งได้เฉพาะรายจ่าย' });
      expect((await api.get('/entries')).body.entries).toEqual([]);
    },
  );

  it.each(NOT_EXPENSE_TYPES)('refuses a meal kind on a %s entry', async (type) => {
    const { record } = await household();

    const reply = await record(type, { mealKind: 'MAIN_MEAL' });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({
      code: 'MEAL_KIND_NOT_ALLOWED',
      message: 'ชนิดค่ากินใช้ได้กับหมวดอาหารและเครื่องดื่มเท่านั้น',
    });
  });
});

describe('เจ้าของรายการ', () => {
  it.each(NOT_EXPENSE_TYPES)('refuses a %s entry recorded for another member', async (type) => {
    const { api, me, partner, record } = await household();

    const forPartner = await record(type, { ownerId: partner.id });
    const forMyself = await record(type, { ownerId: me.id });

    for (const reply of [forPartner, forMyself]) {
      expect(reply.status).toBe(400);
      expect(reply.body).toEqual({ code: 'OWNER_NOT_ALLOWED', message: 'บันทึกได้เฉพาะรายการของตัวเอง' });
    }
    expect((await api.get('/entries')).body.entries).toEqual([]);
  });
});

describe('ช่องที่เว้นว่างในรายการที่ไม่ใช่รายจ่าย', () => {
  it.each(NOT_EXPENSE_TYPES)('records a %s entry whose meal kind is sent empty', async (type) => {
    const { record } = await household();

    const reply = await record(type, { mealKind: null });

    expect(reply.status).toBe(201);
    expect(reply.body.entry.mealKind).toBeNull();
  });

  it.each(['LOAN_OUT', 'LOAN_REPAYMENT'])('records a %s entry whose category is sent empty', async (type) => {
    const { record } = await household();

    const reply = await record(type, { categoryId: null });

    expect(reply.status).toBe(201);
    expect(reply.body.entry.category).toBeNull();
  });
});

describe('หมวดของแต่ละประเภทรายการ', () => {
  it('refuses an expense category for income', async () => {
    const { travel, record } = await household();

    const reply = await record('INCOME', { categoryId: travel.id });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'CATEGORY_NOT_INCOME', message: 'เลือกหมวดของรายรับ' });
  });

  it('refuses an income category for an expense', async () => {
    const { salary, record } = await household();

    const reply = await record('EXPENSE', { categoryId: salary.id });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'CATEGORY_NOT_EXPENSE', message: 'เลือกหมวดของรายจ่าย' });
  });

  it('asks for a category when income has none, and refuses a hidden one', async () => {
    const { record } = await household();
    const retired = await t.db.category.create({ data: { kind: 'INCOME', name: 'งานเสริมเก่า', sortOrder: 1, hidden: true } });

    const none = await record('INCOME', { categoryId: undefined });
    const hidden = await record('INCOME', { categoryId: retired.id });

    expect([none.status, hidden.status]).toEqual([400, 400]);
    expect(none.body).toEqual({ code: 'CATEGORY_REQUIRED', message: 'เลือกหมวด' });
    expect(hidden.body).toEqual({ code: 'CATEGORY_HIDDEN', message: 'หมวดนี้ถูกซ่อนแล้ว เลือกหมวดอื่น' });
  });

  it.each(['LOAN_OUT', 'LOAN_REPAYMENT'])('refuses a category on a %s entry', async (type) => {
    const { api, salary, travel, record } = await household();

    const withIncomeCategory = await record(type, { categoryId: salary.id });
    const withExpenseCategory = await record(type, { categoryId: travel.id });

    for (const reply of [withIncomeCategory, withExpenseCategory]) {
      expect(reply.status).toBe(400);
      expect(reply.body).toEqual({ code: 'CATEGORY_NOT_ALLOWED', message: 'ให้ยืมและรับคืนไม่มีหมวด' });
    }
    expect((await api.get('/entries')).body.entries).toEqual([]);
  });
});

describe('กติกาที่เหมือนกับรายจ่าย', () => {
  it.each(NOT_EXPENSE_TYPES)('holds a %s entry to the same amount, date, title and note rules', async (type) => {
    const { api, record } = await household();

    const replies = await Promise.all([
      record(type, { amount: '0' }),
      record(type, { amount: '12.345' }),
      record(type, { date: '2026-12-03' }),
      record(type, { date: '2026-02-30' }),
      record(type, { title: '   ' }),
      record(type, { note: 'ข'.repeat(501) }),
    ]);

    expect(replies.map((reply) => [reply.status, reply.body.code])).toEqual([
      [400, 'AMOUNT_NOT_POSITIVE'],
      [400, 'INVALID_AMOUNT'],
      [400, 'DATE_IN_FUTURE'],
      [400, 'INVALID_DATE'],
      [400, 'TITLE_REQUIRED'],
      [400, 'NOTE_TOO_LONG'],
    ]);
    expect((await api.get('/entries')).body.entries).toEqual([]);
  });

  it.each(NOT_EXPENSE_TYPES)('keeps the date, trimmed title and note of a %s entry', async (type) => {
    const { record } = await household();

    const reply = await record(type, { amount: '0.01', date: '2026-11-28', title: ' โอนเข้า ', note: ' ครั้งแรก ' });

    expect(reply.status).toBe(201);
    expect(reply.body.entry).toMatchObject({ totalSatang: 1, date: '2026-11-28', title: 'โอนเข้า', note: 'ครั้งแรก' });
  });
});
