import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FOOD_AND_DRINKS_KEY } from '../src/categories/default-categories';
import { seedDefaultCategories } from '../src/categories/seed-default-categories';
import { householdOfTwo, MEMBER, PARTNER } from './fixtures';
import { client, resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const RECORDED_AT = new Date('2026-12-02T05:00:00.000Z');
const EDITED_AT = new Date('2026-12-03T02:30:00.000Z');
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

const clock = new TestClock(RECORDED_AT);
let t: TestApp;

beforeAll(async () => {
  t = await startTestApp({ clock });
});
afterAll(() => t.close());
beforeEach(async () => {
  await resetDatabase(t.db);
  clock.set(RECORDED_AT);
});

interface Ids {
  food: string;
  travel: string;
  salary: string;
  me: string;
  partner: string;
}

async function household() {
  const { api, me, partner } = await householdOfTwo(t);
  await seedDefaultCategories(t.db);
  const food = await t.db.category.findUniqueOrThrow({ where: { key: FOOD_AND_DRINKS_KEY } });
  const travel = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'เดินทาง', sortOrder: 5 } });
  const salary = await t.db.category.create({ data: { kind: 'INCOME', name: 'เงินเดือน', sortOrder: 0 } });
  const partnerApi = client(t.baseUrl);
  await partnerApi.post('/auth/login', { username: PARTNER.username, password: PARTNER.password });
  const recorded = async (fields: Record<string, unknown> = {}) => {
    const reply = await api.post('/entries', { amount: '45', categoryId: travel.id, title: 'ค่ารถเมล์', ...fields });
    expect(reply.status).toBe(201);
    return reply.body.entry as { id: string };
  };
  const ids: Ids = { food: food.id, travel: travel.id, salary: salary.id, me: me.id, partner: partner.id };
  return { api, partnerApi, me, partner, food, travel, salary, recorded, ids };
}

describe('แก้ไขรายการ', () => {
  it('changes every field of an expense and answers the entry as it now stands', async () => {
    const { api, me, partner, food, recorded } = await household();
    const entry = await recorded({ note: 'ไปทำงาน' });

    const reply = await api.put(`/entries/${entry.id}`, {
      type: 'EXPENSE',
      amount: '300.01',
      categoryId: food.id,
      mealKind: 'MAIN_MEAL',
      title: ' หมูกระทะ ',
      date: '2026-11-30',
      note: '',
      splitMethod: 'HALF',
    });

    expect(reply.status).toBe(200);
    expect(reply.body.entry).toMatchObject({
      id: entry.id,
      type: 'EXPENSE',
      totalSatang: 30001,
      category: { id: food.id },
      mealKind: 'MAIN_MEAL',
      title: 'หมูกระทะ',
      date: '2026-11-30',
      note: null,
      splitMethod: 'HALF',
      shares: [
        { member: { id: me.id }, amountSatang: 15001 },
        { member: { id: partner.id }, amountSatang: 15000 },
      ],
    });
    expect((await api.get(`/entries/${entry.id}`)).body.entry).toEqual(reply.body.entry);
  });
});

describe('ใครสร้างและใครแก้ล่าสุด', () => {
  it('names the member who recorded it as the last editor until someone edits it', async () => {
    const { api, me, recorded } = await household();
    const entry = await recorded();

    const reply = await api.get(`/entries/${entry.id}`);

    expect(reply.status).toBe(200);
    expect(reply.body.entry).toMatchObject({
      createdBy: { id: me.id, displayName: MEMBER.displayName },
      createdAt: RECORDED_AT.toISOString(),
      updatedBy: { id: me.id, displayName: MEMBER.displayName },
      updatedAt: RECORDED_AT.toISOString(),
    });
  });

  it('lets the other member edit it, recording them and the time while the creator stays', async () => {
    const { api, partnerApi, me, partner, travel, recorded } = await household();
    const entry = await recorded();
    clock.set(EDITED_AT);

    const reply = await partnerApi.put(`/entries/${entry.id}`, {
      amount: '50',
      categoryId: travel.id,
      title: 'ค่ารถเมล์ปรับอากาศ',
    });

    expect(reply.status).toBe(200);
    expect((await api.get(`/entries/${entry.id}`)).body.entry).toMatchObject({
      title: 'ค่ารถเมล์ปรับอากาศ',
      totalSatang: 5000,
      createdBy: { id: me.id, displayName: MEMBER.displayName },
      createdAt: RECORDED_AT.toISOString(),
      updatedBy: { id: partner.id, displayName: PARTNER.displayName },
      updatedAt: EDITED_AT.toISOString(),
    });
  });
});

describe('การแก้ไขใช้กติกาเดียวกับการสร้าง', () => {
  it.each<[string, (ids: Ids) => Record<string, unknown>, string]>([
    ['an amount of zero', (ids) => ({ amount: '0', categoryId: ids.travel, title: 'ค่ารถ' }), 'AMOUNT_NOT_POSITIVE'],
    ['a blank title', (ids) => ({ amount: '45', categoryId: ids.travel, title: ' ' }), 'TITLE_REQUIRED'],
    [
      'a date after today',
      (ids) => ({ amount: '45', categoryId: ids.travel, title: 'ค่ารถ', date: '2026-12-04' }),
      'DATE_IN_FUTURE',
    ],
    [
      'a note that is too long',
      (ids) => ({ amount: '45', categoryId: ids.travel, title: 'ค่ารถ', note: 'ข'.repeat(501) }),
      'NOTE_TOO_LONG',
    ],
    ['no category', () => ({ amount: '45', title: 'ค่ารถ' }), 'CATEGORY_REQUIRED'],
    [
      'an income category on an expense',
      (ids) => ({ amount: '45', categoryId: ids.salary, title: 'ค่ารถ' }),
      'CATEGORY_NOT_EXPENSE',
    ],
    [
      'food spending with no meal kind',
      (ids) => ({ amount: '45', categoryId: ids.food, title: 'ข้าว' }),
      'MEAL_KIND_REQUIRED',
    ],
    [
      'a meal kind on another category',
      (ids) => ({ amount: '45', categoryId: ids.travel, title: 'ค่ารถ', mealKind: 'MAIN_MEAL' }),
      'MEAL_KIND_NOT_ALLOWED',
    ],
    [
      'custom shares that do not add up',
      (ids) => ({
        amount: '45',
        categoryId: ids.travel,
        title: 'ค่ารถ',
        splitMethod: 'CUSTOM',
        shares: [
          { memberId: ids.me, amount: '20' },
          { memberId: ids.partner, amount: '20' },
        ],
      }),
      'SHARES_NOT_EQUAL_TOTAL',
    ],
    [
      'an unknown entry type',
      (ids) => ({ type: 'TRANSFER', amount: '45', categoryId: ids.travel, title: 'ค่ารถ' }),
      'INVALID_ENTRY_TYPE',
    ],
    [
      'a split on income',
      (ids) => ({ type: 'INCOME', amount: '45', categoryId: ids.salary, title: 'โบนัส', splitMethod: 'HALF' }),
      'SPLIT_NOT_ALLOWED',
    ],
    [
      'a category on a loan',
      (ids) => ({ type: 'LOAN_OUT', amount: '45', categoryId: ids.travel, title: 'เพื่อนยืม' }),
      'CATEGORY_NOT_ALLOWED',
    ],
  ])('refuses an edit with %s and leaves the entry as it was', async (_case, fieldsOf, code) => {
    const { api, ids, recorded } = await household();
    const entry = await recorded();
    const before = (await api.get(`/entries/${entry.id}`)).body.entry;
    clock.set(EDITED_AT);

    const reply = await api.put(`/entries/${entry.id}`, fieldsOf(ids));

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe(code);
    expect((await api.get(`/entries/${entry.id}`)).body.entry).toEqual(before);
  });

  it('gives the odd satang of a halved expense to the member who recorded it, even when the other member edits', async () => {
    const { partnerApi, me, partner, travel, recorded } = await household();
    const entry = await recorded();

    const reply = await partnerApi.put(`/entries/${entry.id}`, {
      amount: '0.03',
      categoryId: travel.id,
      title: 'ค่ารถเมล์',
      splitMethod: 'HALF',
    });

    expect(reply.body.entry.shares).toEqual([
      { member: { id: me.id, displayName: MEMBER.displayName }, amountSatang: 2 },
      { member: { id: partner.id, displayName: PARTNER.displayName }, amountSatang: 1 },
    ]);
  });

  it('gives an expense edited with no split to the member who recorded it, not to the member who edits', async () => {
    const { partnerApi, me, travel, recorded } = await household();
    const entry = await recorded({ splitMethod: 'HALF' });

    const reply = await partnerApi.put(`/entries/${entry.id}`, {
      amount: '45',
      categoryId: travel.id,
      title: 'ค่ารถเมล์',
    });

    expect(reply.body.entry.splitMethod).toBe('SOLO');
    expect(reply.body.entry.shares).toEqual([
      { member: { id: me.id, displayName: MEMBER.displayName }, amountSatang: 4500 },
    ]);
  });
});

describe('เปลี่ยนประเภทรายการตอนแก้ไข', () => {
  it('turns an expense into income owned by the member who recorded it, with no shares left', async () => {
    const { api, partnerApi, me, salary, recorded } = await household();
    const entry = await recorded({ splitMethod: 'HALF' });

    const reply = await partnerApi.put(`/entries/${entry.id}`, {
      type: 'INCOME',
      amount: '500',
      categoryId: salary.id,
      title: 'เงินคืนภาษี',
    });

    expect(reply.status).toBe(200);
    expect((await api.get(`/entries/${entry.id}`)).body.entry).toMatchObject({
      type: 'INCOME',
      category: { id: salary.id },
      owner: { id: me.id, displayName: MEMBER.displayName },
      splitMethod: null,
      mealKind: null,
      shares: [],
    });
  });

  it('keeps the owner of income when the other member edits it', async () => {
    const { partnerApi, me, salary, recorded } = await household();
    const entry = await recorded({ type: 'INCOME', categoryId: salary.id, title: 'เงินเดือน' });

    const reply = await partnerApi.put(`/entries/${entry.id}`, {
      type: 'INCOME',
      amount: '33000',
      categoryId: salary.id,
      title: 'เงินเดือน',
    });

    expect(reply.body.entry.owner).toEqual({ id: me.id, displayName: MEMBER.displayName });
  });

  it('turns income into an expense with shares, and no owner left over from income', async () => {
    const { api, me, food, salary, recorded } = await household();
    const entry = await recorded({ type: 'INCOME', categoryId: salary.id, title: 'เงินเดือน' });

    const reply = await api.put(`/entries/${entry.id}`, {
      type: 'EXPENSE',
      amount: '65',
      categoryId: food.id,
      mealKind: 'SNACK_AND_DRINK',
      title: 'ชานม',
    });

    expect(reply.body.entry).toMatchObject({
      type: 'EXPENSE',
      owner: null,
      category: { id: food.id },
      mealKind: 'SNACK_AND_DRINK',
      splitMethod: 'SOLO',
      shares: [{ member: { id: me.id }, amountSatang: 6500 }],
    });
  });

  it('drops the category and meal kind when food spending becomes a loan', async () => {
    const { api, food, recorded } = await household();
    const entry = await recorded({ categoryId: food.id, mealKind: 'MAIN_MEAL', title: 'ข้าวมันไก่' });

    const reply = await api.put(`/entries/${entry.id}`, { type: 'LOAN_OUT', amount: '65', title: 'ออกค่าข้าวให้เพื่อน' });

    expect(reply.body.entry).toMatchObject({ type: 'LOAN_OUT', category: null, mealKind: null, shares: [] });
  });
});

describe('เจ้าของรายการที่ไม่ใช่คนบันทึก', () => {
  it('keeps income with its owner when the member who recorded it for them edits it', async () => {
    const { api, partner, salary, recorded } = await household();
    const entry = await recorded({ type: 'INCOME', categoryId: salary.id, title: 'เงินเดือน' });
    await t.db.entry.update({ where: { id: entry.id }, data: { ownerId: partner.id } });

    const reply = await api.put(`/entries/${entry.id}`, {
      type: 'LOAN_OUT',
      amount: '700',
      title: 'เพื่อนยืม',
    });

    expect(reply.status).toBe(200);
    expect(reply.body.entry.owner).toEqual({ id: partner.id, displayName: PARTNER.displayName });
  });
});

describe('รายการที่ถูกลบระหว่างที่อีกคนแก้', () => {
  it('answers not found instead of failing when an edit and a delete of the same entry arrive together', async () => {
    const { api, partnerApi, travel, recorded } = await household();
    const entries = await Promise.all(Array.from({ length: 12 }, (_, index) => recorded({ title: `ลงซ้ำ ${index}` })));

    const replies = await Promise.all(
      entries.flatMap((entry) => [
        api.put(`/entries/${entry.id}`, { amount: '50', categoryId: travel.id, title: 'แก้พร้อมกัน' }),
        partnerApi.delete(`/entries/${entry.id}`),
      ]),
    );

    expect(replies.map((reply) => reply.status).filter((status) => ![200, 204, 404].includes(status))).toEqual([]);
    expect((await api.get('/entries')).body.entries).toEqual([]);
  });
});

describe('สองคนแก้รายการเดียวกันพร้อมกัน', () => {
  it('applies both edits one after the other and leaves shares that add up to the total amount', async () => {
    const { api, partnerApi, travel, recorded } = await household();
    const entry = await recorded();

    const replies = await Promise.all(
      Array.from({ length: 8 }, (_, round) =>
        (round % 2 === 0 ? api : partnerApi).put(`/entries/${entry.id}`, {
          amount: `${100 + round}.01`,
          categoryId: travel.id,
          title: 'แก้พร้อมกัน',
          splitMethod: 'HALF',
        }),
      ),
    );

    expect(replies.map((reply) => reply.status)).toEqual(Array.from({ length: 8 }, () => 200));
    const after = (await api.get(`/entries/${entry.id}`)).body.entry as {
      totalSatang: number;
      shares: { amountSatang: number }[];
    };
    expect(after.shares).toHaveLength(2);
    expect(after.shares[0].amountSatang + after.shares[1].amountSatang).toBe(after.totalSatang);
  });
});

describe('หมวดที่ถูกซ่อนหลังบันทึก', () => {
  it('lets income keep its category after that category was hidden', async () => {
    const { api, salary, recorded } = await household();
    const entry = await recorded({ type: 'INCOME', categoryId: salary.id, title: 'เงินเดือน' });
    await t.db.category.update({ where: { id: salary.id }, data: { hidden: true } });

    const reply = await api.put(`/entries/${entry.id}`, {
      type: 'INCOME',
      amount: '33000',
      categoryId: salary.id,
      title: 'เงินเดือน',
    });

    expect(reply.status).toBe(200);
    expect(reply.body.entry.totalSatang).toBe(3300000);
  });

  it('lets an entry keep its category after that category was hidden, but not move to another hidden one', async () => {
    const { api, travel, recorded } = await household();
    const entry = await recorded();
    const retired = await t.db.category.create({
      data: { kind: 'EXPENSE', name: 'หมวดที่เลิกใช้', sortOrder: 9, hidden: true },
    });
    await t.db.category.update({ where: { id: travel.id }, data: { hidden: true } });

    const kept = await api.put(`/entries/${entry.id}`, { amount: '50', categoryId: travel.id, title: 'ค่ารถเมล์' });
    const moved = await api.put(`/entries/${entry.id}`, { amount: '50', categoryId: retired.id, title: 'ค่ารถเมล์' });

    expect(kept.status).toBe(200);
    expect(kept.body.entry.totalSatang).toBe(5000);
    expect(moved.status).toBe(400);
    expect(moved.body.code).toBe('CATEGORY_HIDDEN');
  });
});

describe('ลบรายการ', () => {
  it('removes the entry for good and leaves the others', async () => {
    const { api, partnerApi, recorded } = await household();
    const doomed = await recorded({ title: 'ลงซ้ำ', splitMethod: 'HALF' });
    const kept = await recorded({ title: 'ค่ารถเมล์' });

    const reply = await partnerApi.delete(`/entries/${doomed.id}`);

    expect(reply.status).toBe(204);
    expect((await api.get(`/entries/${doomed.id}`)).status).toBe(404);
    expect((await api.get('/entries')).body.entries.map((entry: { id: string }) => entry.id)).toEqual([kept.id]);
    expect((await api.delete(`/entries/${doomed.id}`)).status).toBe(404);
  });
});

describe('รายการที่ไม่มีอยู่', () => {
  it.each([UNKNOWN_ID, 'not-a-uuid'])('answers that entry %j was not found, for reading, editing and deleting', async (id) => {
    const { api, travel } = await household();

    const replies = [
      await api.get(`/entries/${id}`),
      await api.put(`/entries/${id}`, { amount: '45', categoryId: travel.id, title: 'ค่ารถเมล์' }),
      await api.delete(`/entries/${id}`),
    ];

    for (const reply of replies) {
      expect(reply.status).toBe(404);
      expect(reply.body).toEqual({ code: 'ENTRY_NOT_FOUND', message: 'ไม่พบรายการนี้' });
    }
  });

  it('is closed to visitors without a session, and the entry stays as it was', async () => {
    const { api, travel, recorded } = await household();
    const entry = await recorded();
    const visitor = client(t.baseUrl);

    const replies = [
      await visitor.get(`/entries/${entry.id}`),
      await visitor.put(`/entries/${entry.id}`, { amount: '1', categoryId: travel.id, title: 'แก้โดยคนนอก' }),
      await visitor.delete(`/entries/${entry.id}`),
    ];

    expect(replies.map((reply) => reply.status)).toEqual([401, 401, 401]);
    expect((await api.get(`/entries/${entry.id}`)).body.entry).toMatchObject({ title: 'ค่ารถเมล์', totalSatang: 4500 });
  });
});
