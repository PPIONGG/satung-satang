import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FOOD_AND_DRINKS_KEY } from '../src/categories/default-categories';
import { seedDefaultCategories } from '../src/categories/seed-default-categories';
import { loggedInClient } from './fixtures';
import { client, resetDatabase, startTestApp, type TestApp } from './harness';

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

let t: TestApp;

beforeAll(async () => {
  t = await startTestApp();
});
afterAll(() => t.close());
beforeEach(() => resetDatabase(t.db));

interface ManagedCategory {
  id: string;
  name: string;
  hidden: boolean;
  system: boolean;
  hasEntries: boolean;
}

async function settings() {
  const api = await loggedInClient(t);
  await seedDefaultCategories(t.db);
  const food = await t.db.category.findUniqueOrThrow({ where: { key: FOOD_AND_DRINKS_KEY } });
  const add = async (kind: string, name: unknown) => api.post('/categories', { kind, name });
  const added = async (kind: string, name: string) => {
    const reply = await add(kind, name);
    expect(reply.status).toBe(201);
    return reply.body.category as ManagedCategory;
  };
  const all = async (kind: string) => (await api.get(`/categories/all?kind=${kind}`)).body.categories as ManagedCategory[];
  const names = async (kind: string) => (await all(kind)).map((category) => category.name);
  const inForm = async (kind: string) =>
    ((await api.get(`/categories?kind=${kind}`)).body.categories as { name: string }[]).map((category) => category.name);
  const recordExpense = async (categoryId: string, fields: Record<string, unknown> = {}) => {
    const reply = await api.post('/entries', { amount: '45', categoryId, title: 'รายการทดสอบ', ...fields });
    expect(reply.status).toBe(201);
    return reply.body.entry as { id: string };
  };
  return { api, food, add, added, all, names, inForm, recordExpense };
}

describe('เพิ่มหมวด', () => {
  it('adds an expense category after the ones that exist, and it shows up when recording', async () => {
    const { added, all, inForm } = await settings();

    const travel = await added('EXPENSE', '  เดินทาง ');

    expect(travel).toMatchObject({ name: 'เดินทาง', hidden: false, system: false, hasEntries: false });
    expect((await all('EXPENSE')).map((category) => category.name)).toEqual(['อาหารและเครื่องดื่ม', 'เดินทาง']);
    expect(await inForm('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม', 'เดินทาง']);
  });

  it('adds an income category, kept apart from expense categories', async () => {
    const { added, names } = await settings();

    await added('INCOME', 'เงินเดือน');
    await added('INCOME', 'งานเสริม');

    expect(await names('INCOME')).toEqual(['เงินเดือน', 'งานเสริม']);
    expect(await names('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม']);
  });

  it('lets an income category and an expense category share a name, but not two of the same kind', async () => {
    const { add, added, names } = await settings();
    await added('EXPENSE', 'อื่น ๆ');

    const otherKind = await add('INCOME', 'อื่น ๆ');
    const sameKind = await add('EXPENSE', ' อื่น ๆ ');

    expect(otherKind.status).toBe(201);
    expect(sameKind.status).toBe(409);
    expect(sameKind.body).toEqual({ code: 'CATEGORY_NAME_TAKEN', message: 'มีหมวดชื่อนี้แล้ว' });
    expect(await names('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม', 'อื่น ๆ']);
  });

  it.each([
    [undefined, 'CATEGORY_NAME_REQUIRED'],
    ['', 'CATEGORY_NAME_REQUIRED'],
    ['   ', 'CATEGORY_NAME_REQUIRED'],
    [7, 'CATEGORY_NAME_REQUIRED'],
    ['ก'.repeat(41), 'CATEGORY_NAME_TOO_LONG'],
    ['ค่า\u0000รถ', 'INVALID_CATEGORY_NAME'],
  ])('refuses %j as the name of a category', async (name, code) => {
    const { add, names } = await settings();

    const reply = await add('EXPENSE', name);

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe(code);
    expect(await names('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม']);
  });

  it('accepts a name of forty characters', async () => {
    const { add } = await settings();

    expect((await add('EXPENSE', 'ก'.repeat(40))).status).toBe(201);
  });

  it.each(['LOAN_OUT', 'expense', undefined])('refuses %j as the kind of a category', async (kind) => {
    const { api } = await settings();

    const added = await api.post('/categories', { kind, name: 'เดินทาง' });
    const listed = await api.get(`/categories/all?kind=${kind}`);

    for (const reply of [added, listed]) {
      expect(reply.status).toBe(400);
      expect(reply.body).toEqual({ code: 'INVALID_CATEGORY_KIND', message: 'ไม่รู้จักชนิดหมวดนี้' });
    }
  });
});

describe('เปลี่ยนชื่อหมวด', () => {
  it('renames a category, and entries recorded before stay in it under the new name', async () => {
    const { api, added, recordExpense } = await settings();
    const travel = await added('EXPENSE', 'เดินทาง');
    const entry = await recordExpense(travel.id);

    const reply = await api.patch(`/categories/${travel.id}`, { name: ' ค่าเดินทาง ' });

    expect(reply.status).toBe(200);
    expect(reply.body.category).toMatchObject({ id: travel.id, name: 'ค่าเดินทาง', hasEntries: true });
    expect((await api.get(`/entries/${entry.id}`)).body.entry.category).toEqual({ id: travel.id, name: 'ค่าเดินทาง' });
  });

  it('renames food and drinks, which still asks for a meal kind', async () => {
    const { api, food } = await settings();

    const reply = await api.patch(`/categories/${food.id}`, { name: 'กับข้าวและขนม' });

    expect(reply.status).toBe(200);
    expect((await api.get('/categories?kind=EXPENSE')).body.categories).toEqual([
      { id: food.id, name: 'กับข้าวและขนม', requiresMealKind: true },
    ]);
  });

  it('refuses a name another category of the same kind has, and keeps its own name when sent unchanged', async () => {
    const { api, added, names } = await settings();
    const travel = await added('EXPENSE', 'เดินทาง');
    await added('EXPENSE', 'ของใช้ในบ้าน');

    const taken = await api.patch(`/categories/${travel.id}`, { name: 'ของใช้ในบ้าน' });
    const unchanged = await api.patch(`/categories/${travel.id}`, { name: 'เดินทาง' });

    expect(taken.status).toBe(409);
    expect(taken.body.code).toBe('CATEGORY_NAME_TAKEN');
    expect(unchanged.status).toBe(200);
    expect(await names('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม', 'เดินทาง', 'ของใช้ในบ้าน']);
  });

  it('refuses a blank name and keeps the old one', async () => {
    const { api, added, names } = await settings();
    const travel = await added('EXPENSE', 'เดินทาง');

    const reply = await api.patch(`/categories/${travel.id}`, { name: '  ' });

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe('CATEGORY_NAME_REQUIRED');
    expect(await names('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม', 'เดินทาง']);
  });
});

describe('ซ่อนหมวด', () => {
  it('hides a category from recording while its old entries and totals keep its name', async () => {
    const { api, added, all, inForm, recordExpense } = await settings();
    const travel = await added('EXPENSE', 'เดินทาง');
    const entry = await recordExpense(travel.id);

    const reply = await api.patch(`/categories/${travel.id}`, { hidden: true });

    expect(reply.status).toBe(200);
    expect(reply.body.category).toMatchObject({ name: 'เดินทาง', hidden: true });
    expect(await inForm('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม']);
    expect((await all('EXPENSE')).map((category) => [category.name, category.hidden])).toEqual([
      ['อาหารและเครื่องดื่ม', false],
      ['เดินทาง', true],
    ]);
    expect((await api.get(`/entries/${entry.id}`)).body.entry.category.name).toBe('เดินทาง');
    expect((await api.get('/cycle-summary')).body.expenseByCategory[0].category.name).toBe('เดินทาง');
  });

  it('shows a hidden category again', async () => {
    const { api, added, inForm } = await settings();
    const travel = await added('EXPENSE', 'เดินทาง');
    await api.patch(`/categories/${travel.id}`, { hidden: true });

    const reply = await api.patch(`/categories/${travel.id}`, { hidden: false });

    expect(reply.status).toBe(200);
    expect(await inForm('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม', 'เดินทาง']);
  });

  it('refuses to hide food and drinks', async () => {
    const { api, food, inForm } = await settings();

    const reply = await api.patch(`/categories/${food.id}`, { hidden: true });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'SYSTEM_CATEGORY', message: 'หมวดอาหารและเครื่องดื่มซ่อนและลบไม่ได้' });
    expect(await inForm('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม']);
  });

  it.each(['yes', 1, null])('refuses %j as whether a category is hidden', async (hidden) => {
    const { api, added, inForm } = await settings();
    const travel = await added('EXPENSE', 'เดินทาง');

    const reply = await api.patch(`/categories/${travel.id}`, { hidden });

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe('INVALID_HIDDEN');
    expect(await inForm('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม', 'เดินทาง']);
  });

  it('marks food and drinks as the system category', async () => {
    const { added, all } = await settings();
    await added('EXPENSE', 'เดินทาง');

    expect((await all('EXPENSE')).map((category) => [category.name, category.system])).toEqual([
      ['อาหารและเครื่องดื่ม', true],
      ['เดินทาง', false],
    ]);
  });
});

describe('ลบหมวด', () => {
  it('deletes a category that has no entries', async () => {
    const { api, added, names } = await settings();
    const travel = await added('EXPENSE', 'เดินทาง');

    const reply = await api.delete(`/categories/${travel.id}`);

    expect(reply.status).toBe(204);
    expect(await names('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม']);
  });

  it('refuses to delete a category that has entries, and can delete it once they are gone', async () => {
    const { api, added, all, names, recordExpense } = await settings();
    const travel = await added('EXPENSE', 'เดินทาง');
    const entry = await recordExpense(travel.id);

    const refused = await api.delete(`/categories/${travel.id}`);

    expect(refused.status).toBe(409);
    expect(refused.body).toEqual({
      code: 'CATEGORY_HAS_ENTRIES',
      message: 'ลบไม่ได้ เพราะหมวดนี้มีรายการแล้ว ให้ซ่อนหมวดแทน',
    });
    expect((await all('EXPENSE')).find((category) => category.id === travel.id)?.hasEntries).toBe(true);

    await api.delete(`/entries/${entry.id}`);

    expect((await api.delete(`/categories/${travel.id}`)).status).toBe(204);
    expect(await names('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม']);
  });

  it('refuses to delete food and drinks even with no entries', async () => {
    const { api, food, names } = await settings();

    const reply = await api.delete(`/categories/${food.id}`);

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe('SYSTEM_CATEGORY');
    expect(await names('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม']);
  });
});

describe('เรียงลำดับหมวด', () => {
  it('puts the categories of a kind in the given order, in settings and when recording', async () => {
    const { api, food, added, names, inForm } = await settings();
    const travel = await added('EXPENSE', 'เดินทาง');
    const home = await added('EXPENSE', 'ของใช้ในบ้าน');
    await api.patch(`/categories/${home.id}`, { hidden: true });

    const reply = await api.put('/categories/order', { kind: 'EXPENSE', ids: [home.id, travel.id, food.id] });

    expect(reply.status).toBe(200);
    expect(await names('EXPENSE')).toEqual(['ของใช้ในบ้าน', 'เดินทาง', 'อาหารและเครื่องดื่ม']);
    expect(await inForm('EXPENSE')).toEqual(['เดินทาง', 'อาหารและเครื่องดื่ม']);
  });

  it('adds a new category after the reordered ones', async () => {
    const { api, food, added, names } = await settings();
    const travel = await added('EXPENSE', 'เดินทาง');
    await api.put('/categories/order', { kind: 'EXPENSE', ids: [travel.id, food.id] });

    await added('EXPENSE', 'ของใช้ในบ้าน');

    expect(await names('EXPENSE')).toEqual(['เดินทาง', 'อาหารและเครื่องดื่ม', 'ของใช้ในบ้าน']);
  });

  it.each<[string, (ids: { food: string; travel: string; salary: string }) => unknown]>([
    ['a category left out', (ids) => [ids.travel]],
    ['a category listed twice', (ids) => [ids.travel, ids.travel]],
    ['a category of the other kind', (ids) => [ids.travel, ids.food, ids.salary]],
    ['an unknown category', (ids) => [ids.travel, UNKNOWN_ID]],
    ['something that is not a list', () => 'travel first'],
    ['a list of things that are not ids', () => [1, 2]],
  ])('refuses an order with %s and keeps the order as it was', async (_case, idsOf) => {
    const { api, food, added, names } = await settings();
    const travel = await added('EXPENSE', 'เดินทาง');
    const salary = await added('INCOME', 'เงินเดือน');

    const reply = await api.put('/categories/order', {
      kind: 'EXPENSE',
      ids: idsOf({ food: food.id, travel: travel.id, salary: salary.id }),
    });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_CATEGORY_ORDER', message: 'ลำดับหมวดไม่ครบหรือไม่ถูกต้อง โหลดหน้าใหม่แล้วลองอีกครั้ง' });
    expect(await names('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม', 'เดินทาง']);
  });
});

describe('หมวดที่ไม่มีอยู่ และคนนอก', () => {
  it.each([UNKNOWN_ID, 'not-a-uuid'])('answers that category %j was not found', async (id) => {
    const { api } = await settings();

    const replies = [await api.patch(`/categories/${id}`, { name: 'ชื่อใหม่' }), await api.delete(`/categories/${id}`)];

    for (const reply of replies) {
      expect(reply.status).toBe(404);
      expect(reply.body).toEqual({ code: 'CATEGORY_NOT_FOUND', message: 'ไม่พบหมวดนี้' });
    }
  });

  it('is closed to visitors without a session', async () => {
    const { added, names } = await settings();
    const travel = await added('EXPENSE', 'เดินทาง');
    const visitor = client(t.baseUrl);

    const replies = [
      await visitor.get('/categories/all?kind=EXPENSE'),
      await visitor.post('/categories', { kind: 'EXPENSE', name: 'ของคนนอก' }),
      await visitor.patch(`/categories/${travel.id}`, { name: 'ของคนนอก' }),
      await visitor.put('/categories/order', { kind: 'EXPENSE', ids: [travel.id] }),
      await visitor.delete(`/categories/${travel.id}`),
    ];

    expect(replies.map((reply) => reply.status)).toEqual([401, 401, 401, 401, 401]);
    expect(await names('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม', 'เดินทาง']);
  });
});

describe('คำขอแก้หมวดที่ผิดปกติ', () => {
  it('changes nothing when asked to rename and hide food and drinks at once', async () => {
    const { api, food, names, inForm } = await settings();

    const reply = await api.patch(`/categories/${food.id}`, { name: 'กับข้าว', hidden: true });

    expect(reply.status).toBe(400);
    expect(reply.body.code).toBe('SYSTEM_CATEGORY');
    expect(await names('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม']);
    expect(await inForm('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม']);
  });

  it('leaves a category as it is when asked to change nothing', async () => {
    const { api, added, all } = await settings();
    const travel = await added('EXPENSE', 'เดินทาง');
    await api.patch(`/categories/${travel.id}`, { hidden: true });

    const reply = await api.patch(`/categories/${travel.id}`, {});

    expect(reply.status).toBe(200);
    expect((await all('EXPENSE')).find((category) => category.id === travel.id)).toMatchObject({
      name: 'เดินทาง',
      hidden: true,
    });
  });

  it('refuses to delete a category that a budget is set on', async () => {
    const { api, added, names } = await settings();
    const travel = await added('EXPENSE', 'เดินทาง');
    const me = (await api.get('/auth/me')).body.member as { id: string };
    await t.db.budget.create({
      data: {
        categoryId: travel.id,
        scope: 'HOUSEHOLD',
        effectiveFrom: new Date(0),
        amountSatang: 100000,
        updatedById: me.id,
        updatedAt: new Date(0),
      },
    });

    const reply = await api.delete(`/categories/${travel.id}`);

    expect(reply.status).toBe(409);
    expect(reply.body.code).toBe('CATEGORY_HAS_ENTRIES');
    expect(await names('EXPENSE')).toEqual(['อาหารและเครื่องดื่ม', 'เดินทาง']);
  });
});
