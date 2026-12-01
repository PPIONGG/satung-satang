import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedDefaultCategories } from '../src/categories/seed-default-categories';
import { loggedInClient } from './fixtures';
import { client, resetDatabase, startTestApp, type TestApp } from './harness';

const FOOD_AND_DRINKS = 'อาหารและเครื่องดื่ม';

let t: TestApp;

beforeAll(async () => {
  t = await startTestApp();
});
afterAll(() => t.close());
beforeEach(() => resetDatabase(t.db));

async function categoryNames(api: Awaited<ReturnType<typeof loggedInClient>>, kind: string) {
  const reply = await api.get(`/categories?kind=${kind}`);
  expect(reply.status).toBe(200);
  return (reply.body.categories as { name: string }[]).map((category) => category.name);
}

describe('หมวดตั้งต้น', () => {
  it('creates the default categories with food and drinks as the first expense category', async () => {
    const api = await loggedInClient(t);

    await seedDefaultCategories(t.db);

    expect((await categoryNames(api, 'EXPENSE'))[0]).toBe(FOOD_AND_DRINKS);
  });

  it('creates nothing new when the command runs again', async () => {
    const api = await loggedInClient(t);
    await seedDefaultCategories(t.db);
    const afterFirstRun = [await categoryNames(api, 'EXPENSE'), await categoryNames(api, 'INCOME')];

    await seedDefaultCategories(t.db);

    expect([await categoryNames(api, 'EXPENSE'), await categoryNames(api, 'INCOME')]).toEqual(afterFirstRun);
    expect((await categoryNames(api, 'EXPENSE')).filter((name) => name === FOOD_AND_DRINKS)).toHaveLength(1);
  });

  it('does not bring back a default category under its old name after it was renamed', async () => {
    const api = await loggedInClient(t);
    await seedDefaultCategories(t.db);
    await t.db.category.updateMany({ where: { name: FOOD_AND_DRINKS }, data: { name: 'กับข้าวและขนม' } });

    await seedDefaultCategories(t.db);

    const names = await categoryNames(api, 'EXPENSE');
    expect(names).toContain('กับข้าวและขนม');
    expect(names).not.toContain(FOOD_AND_DRINKS);
  });
});

describe('รายการหมวดสำหรับฟอร์มบันทึก', () => {
  it('lists the categories of the asked kind in their set order, leaving out hidden ones', async () => {
    const api = await loggedInClient(t);
    await t.db.category.createMany({
      data: [
        { kind: 'EXPENSE', name: 'เดินทาง', sortOrder: 2 },
        { kind: 'EXPENSE', name: 'ของใช้ในบ้าน', sortOrder: 1 },
        { kind: 'EXPENSE', name: 'หมวดที่เลิกใช้', sortOrder: 0, hidden: true },
        { kind: 'INCOME', name: 'เงินเดือน', sortOrder: 0 },
      ],
    });

    expect(await categoryNames(api, 'EXPENSE')).toEqual(['ของใช้ในบ้าน', 'เดินทาง']);
    expect(await categoryNames(api, 'INCOME')).toEqual(['เงินเดือน']);
  });

  it('answers each category with the id an entry refers to', async () => {
    const api = await loggedInClient(t);
    const travel = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'เดินทาง', sortOrder: 0 } });

    const reply = await api.get('/categories?kind=EXPENSE');

    expect(reply.body.categories).toEqual([{ id: travel.id, name: 'เดินทาง', requiresMealKind: false }]);
  });

  it('marks food and drinks as the only category that needs a meal kind, even after it was renamed', async () => {
    const api = await loggedInClient(t);
    await seedDefaultCategories(t.db);
    await t.db.category.updateMany({ where: { name: FOOD_AND_DRINKS }, data: { name: 'กับข้าวและขนม' } });
    await t.db.category.create({ data: { kind: 'EXPENSE', name: 'เดินทาง', sortOrder: 5 } });

    const reply = await api.get('/categories?kind=EXPENSE');

    expect(reply.body.categories.map((c: { name: string; requiresMealKind: boolean }) => [c.name, c.requiresMealKind])).toEqual([
      ['กับข้าวและขนม', true],
      ['เดินทาง', false],
    ]);
  });

  it('refuses a kind that is not income or expense, in Thai', async () => {
    const api = await loggedInClient(t);

    const reply = await api.get('/categories?kind=LOAN_OUT');

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_CATEGORY_KIND', message: 'ไม่รู้จักชนิดหมวดนี้' });
  });

  it('is closed to visitors without a session', async () => {
    const reply = await client(t.baseUrl).get('/categories?kind=EXPENSE');

    expect(reply.status).toBe(401);
  });
});
