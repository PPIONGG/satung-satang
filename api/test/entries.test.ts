import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loggedInClient, MEMBER } from './fixtures';
import { client, resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const LATE_EVENING_IN_BANGKOK = new Date('2026-12-01T17:30:00.000Z');
const TODAY_IN_THAILAND = '2026-12-02';

const clock = new TestClock(LATE_EVENING_IN_BANGKOK);
let t: TestApp;

beforeAll(async () => {
  t = await startTestApp({ clock });
});
afterAll(() => t.close());
beforeEach(async () => {
  await resetDatabase(t.db);
  clock.set(LATE_EVENING_IN_BANGKOK);
});

async function expenseCategory(name = 'เดินทาง') {
  return t.db.category.create({ data: { kind: 'EXPENSE', name, sortOrder: 0 } });
}

async function memberApi() {
  const api = await loggedInClient(t);
  const me = (await api.get('/auth/me')).body.member as { id: string; displayName: string };
  return { api, me };
}

let recorder: Promise<{ api: Awaited<ReturnType<typeof loggedInClient>>; categoryId: string }> | undefined;
beforeEach(() => {
  recorder = undefined;
});

async function recordWith(fields: Record<string, unknown>) {
  recorder ??= Promise.all([loggedInClient(t), expenseCategory()]).then(([api, travel]) => ({
    api,
    categoryId: travel.id,
  }));
  const { api, categoryId } = await recorder;
  return api.post('/entries', { amount: '45', categoryId, title: 'ค่ารถเมล์', ...fields });
}

const recordAmount = (amount: unknown) => recordWith({ amount });

describe('จำนวนเงิน', () => {
  it.each([
    ['185.50', 18550],
    ['185.5', 18550],
    ['0.01', 1],
    [' 1200 ', 120000],
    ['9999999.99', 999999999],
    ['00000045', 4500],
  ])('stores %j baht as %i satang', async (amount, satang) => {
    const reply = await recordAmount(amount);

    expect(reply.status).toBe(201);
    expect(reply.body.entry.totalSatang).toBe(satang);
    expect(reply.body.entry.shares[0].amountSatang).toBe(satang);
  });

  it.each(['0', '0.00', '-5', '-0.01'])('refuses %j as not more than zero, in Thai', async (amount) => {
    const reply = await recordAmount(amount);

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'AMOUNT_NOT_POSITIVE', message: 'จำนวนเงินต้องมากกว่าศูนย์' });
  });

  it.each(['abc', '1.234', '1,200', '12.', '.5', '1e3', 185.5])('refuses %j as not an amount of baht', async (amount) => {
    const reply = await recordAmount(amount);

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_AMOUNT', message: 'จำนวนเงินไม่ถูกต้อง' });
  });

  it.each([undefined, null, '', '   '])('asks for an amount when it is %j', async (amount) => {
    const reply = await recordAmount(amount);

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'AMOUNT_REQUIRED', message: 'กรอกจำนวนเงิน' });
  });

  it.each(['10000000', '10000000.00', '1'.repeat(400)])('refuses %j as more than ฿9,999,999.99', async (amount) => {
    const reply = await recordAmount(amount);

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'AMOUNT_TOO_LARGE', message: 'จำนวนเงินต้องไม่เกิน ฿9,999,999.99' });
  });

  it('records nothing when the amount is refused', async () => {
    await recordAmount('0');

    const { api } = await recorder!;
    expect((await api.get('/entries')).body.entries).toEqual([]);
  });

  it('asks for an amount when the request has no body at all', async () => {
    await recordAmount('1');
    const { api } = await recorder!;
    const cookie = [...api.cookies()].map(([name, value]) => `${name}=${value}`).join('; ');

    const res = await fetch(`${t.baseUrl}/entries`, { method: 'POST', headers: { cookie } });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code: 'AMOUNT_REQUIRED', message: 'กรอกจำนวนเงิน' });
  });
});

describe('วันที่ของรายการ', () => {
  it('records an entry on an earlier date', async () => {
    const reply = await recordWith({ date: '2026-11-25' });

    expect(reply.status).toBe(201);
    expect(reply.body.entry.date).toBe('2026-11-25');
  });

  it('accepts today in Thailand even while it is still yesterday in UTC', async () => {
    const reply = await recordWith({ date: TODAY_IN_THAILAND });

    expect(reply.status).toBe(201);
  });

  it('refuses tomorrow in Thailand, in Thai', async () => {
    const reply = await recordWith({ date: '2026-12-03' });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'DATE_IN_FUTURE', message: 'วันที่ต้องไม่เกินวันนี้' });
  });

  it.each(['2026-02-30', '2026-13-01', '02/12/2026', 'yesterday', 20261202])('refuses %j as not a date', async (date) => {
    const reply = await recordWith({ date });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_DATE', message: 'วันที่ไม่ถูกต้อง' });
  });
});

describe('ชื่อรายการและหมายเหตุ', () => {
  it('trims the title and keeps a note', async () => {
    const reply = await recordWith({ title: '  ค่ารถเมล์ ', note: ' ไปทำงาน ' });

    expect(reply.body.entry).toMatchObject({ title: 'ค่ารถเมล์', note: 'ไปทำงาน' });
  });

  it('keeps no note when the note is blank', async () => {
    const reply = await recordWith({ note: '   ' });

    expect(reply.body.entry.note).toBeNull();
  });

  it.each([
    ['a NUL character', 'title', 'ค่า\u0000รถ', 'INVALID_TITLE', 'ชื่อรายการมีอักขระที่ใช้ไม่ได้'],
    ['a broken surrogate', 'title', '\uD800ค่ารถ', 'INVALID_TITLE', 'ชื่อรายการมีอักขระที่ใช้ไม่ได้'],
    ['a NUL character', 'note', 'ไป\u0000ทำงาน', 'INVALID_NOTE', 'หมายเหตุไม่ถูกต้อง'],
    ['a broken surrogate', 'note', 'ไปทำงาน\uDC00', 'INVALID_NOTE', 'หมายเหตุไม่ถูกต้อง'],
  ])('refuses %s in the %s instead of failing', async (_case, field, text, code, message) => {
    const reply = await recordWith({ [field]: text });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code, message });
  });

  it('keeps no note when the note is null', async () => {
    const reply = await recordWith({ note: null });

    expect(reply.status).toBe(201);
    expect(reply.body.entry.note).toBeNull();
  });

  it.each([undefined, '', '   ', 42])('asks for a title when it is %j', async (title) => {
    const reply = await recordWith({ title });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'TITLE_REQUIRED', message: 'กรอกชื่อรายการ' });
  });

  it('refuses a title longer than 100 characters', async () => {
    const atLimit = await recordWith({ title: 'ก'.repeat(100) });
    const overLimit = await recordWith({ title: 'ก'.repeat(101) });

    expect(atLimit.status).toBe(201);
    expect(overLimit.status).toBe(400);
    expect(overLimit.body).toEqual({ code: 'TITLE_TOO_LONG', message: 'ชื่อรายการยาวได้ไม่เกิน 100 ตัวอักษร' });
  });

  it('refuses a note longer than 500 characters, or one that is not text', async () => {
    const atLimit = await recordWith({ note: 'ข'.repeat(500) });
    const overLimit = await recordWith({ note: 'ข'.repeat(501) });
    const notText = await recordWith({ note: 7 });

    expect(atLimit.status).toBe(201);
    expect(overLimit.body).toEqual({ code: 'NOTE_TOO_LONG', message: 'หมายเหตุยาวได้ไม่เกิน 500 ตัวอักษร' });
    expect(notText.body).toEqual({ code: 'INVALID_NOTE', message: 'หมายเหตุไม่ถูกต้อง' });
  });
});

describe('หมวดของรายจ่าย', () => {
  it.each([undefined, null, ''])('asks for a category when it is %j', async (categoryId) => {
    const reply = await recordWith({ categoryId });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'CATEGORY_REQUIRED', message: 'เลือกหมวด' });
  });

  it.each(['00000000-0000-4000-8000-000000000000', 'not-a-uuid', 5])(
    'refuses %j as a category that does not exist',
    async (categoryId) => {
      const reply = await recordWith({ categoryId });

      expect(reply.status).toBe(400);
      expect(reply.body).toEqual({ code: 'CATEGORY_NOT_FOUND', message: 'ไม่พบหมวดนี้ เลือกหมวดใหม่' });
    },
  );

  it('refuses an income category for an expense', async () => {
    const salary = await t.db.category.create({ data: { kind: 'INCOME', name: 'เงินเดือน', sortOrder: 0 } });

    const reply = await recordWith({ categoryId: salary.id });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'CATEGORY_NOT_EXPENSE', message: 'เลือกหมวดของรายจ่าย' });
  });

  it('refuses a hidden category', async () => {
    const retired = await t.db.category.create({
      data: { kind: 'EXPENSE', name: 'หมวดที่เลิกใช้', sortOrder: 0, hidden: true },
    });

    const reply = await recordWith({ categoryId: retired.id });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'CATEGORY_HIDDEN', message: 'หมวดนี้ถูกซ่อนแล้ว เลือกหมวดอื่น' });
  });
});

describe('บันทึกรายจ่ายของตัวเองคนเดียว', () => {
  it('records an expense with its full amount as the share of the member who recorded it', async () => {
    const { api, me } = await memberApi();
    const travel = await expenseCategory();

    const reply = await api.post('/entries', { amount: '120', categoryId: travel.id, title: 'ค่ารถไฟฟ้า' });

    expect(reply.status).toBe(201);
    expect(reply.body.entry).toMatchObject({
      type: 'EXPENSE',
      title: 'ค่ารถไฟฟ้า',
      note: null,
      totalSatang: 12000,
      category: { id: travel.id, name: 'เดินทาง' },
      splitMethod: 'SOLO',
      shares: [{ member: { id: me.id, displayName: MEMBER.displayName }, amountSatang: 12000 }],
      createdBy: { id: me.id, displayName: MEMBER.displayName },
      createdAt: LATE_EVENING_IN_BANGKOK.toISOString(),
    });
  });

  it("dates a new entry today in Thailand's calendar when no date is given", async () => {
    const { api } = await memberApi();
    const travel = await expenseCategory();

    const reply = await api.post('/entries', { amount: '45', categoryId: travel.id, title: 'ค่ารถเมล์' });

    expect(reply.body.entry.date).toBe(TODAY_IN_THAILAND);
  });

  it('lists recorded entries newest date first, and the latest recorded first within a day', async () => {
    const { api } = await memberApi();
    const travel = await expenseCategory();
    await api.post('/entries', { amount: '30', categoryId: travel.id, title: 'มอเตอร์ไซค์รับจ้าง', date: '2026-11-28' });
    await api.post('/entries', { amount: '45', categoryId: travel.id, title: 'ค่ารถเมล์' });
    clock.advanceDays(0.01);
    await api.post('/entries', { amount: '120', categoryId: travel.id, title: 'ค่ารถไฟฟ้า' });

    const reply = await api.get('/entries');

    expect(reply.status).toBe(200);
    expect(reply.body.entries.map((entry: { title: string }) => entry.title)).toEqual([
      'ค่ารถไฟฟ้า',
      'ค่ารถเมล์',
      'มอเตอร์ไซค์รับจ้าง',
    ]);
  });

  it('is closed to visitors without a session, for both recording and listing', async () => {
    const travel = await expenseCategory();
    const visitor = client(t.baseUrl);

    const record = await visitor.post('/entries', { amount: '45', categoryId: travel.id, title: 'ค่ารถเมล์' });
    const list = await visitor.get('/entries');

    expect(record.status).toBe(401);
    expect(list.status).toBe(401);
    expect((await (await loggedInClient(t)).get('/entries')).body.entries).toEqual([]);
  });
});
