import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FOOD_AND_DRINKS_KEY } from '../src/categories/default-categories';
import { seedDefaultCategories } from '../src/categories/seed-default-categories';
import { loggedInClient } from './fixtures';
import { resetDatabase, startTestApp, type TestApp } from './harness';

let t: TestApp;

beforeAll(async () => {
  t = await startTestApp();
});
afterAll(() => t.close());
beforeEach(() => resetDatabase(t.db));

async function recorder() {
  const api = await loggedInClient(t);
  await seedDefaultCategories(t.db);
  const food = await t.db.category.findUniqueOrThrow({ where: { key: FOOD_AND_DRINKS_KEY } });
  const travel = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'เดินทาง', sortOrder: 9 } });
  const recordFood = (fields: Record<string, unknown>) =>
    api.post('/entries', { amount: '65', categoryId: food.id, title: 'ข้าวมันไก่', ...fields });
  const recordTravel = (fields: Record<string, unknown>) =>
    api.post('/entries', { amount: '45', categoryId: travel.id, title: 'ค่ารถเมล์', ...fields });
  return { api, food, travel, recordFood, recordTravel };
}

describe('ชนิดค่ากิน', () => {
  it.each(['MAIN_MEAL', 'SNACK_AND_DRINK'])('records food spending as %s', async (mealKind) => {
    const { api, recordFood } = await recorder();

    const reply = await recordFood({ mealKind });

    expect(reply.status).toBe(201);
    expect(reply.body.entry.mealKind).toBe(mealKind);
    expect((await api.get('/entries')).body.entries[0].mealKind).toBe(mealKind);
  });

  it.each([undefined, null, ''])('refuses food spending whose meal kind is %j', async (mealKind) => {
    const { api, recordFood } = await recorder();

    const reply = await recordFood({ mealKind });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'MEAL_KIND_REQUIRED', message: 'เลือกชนิดค่ากิน' });
    expect((await api.get('/entries')).body.entries).toEqual([]);
  });

  it.each(['main_meal', 'DESSERT', 3, true])('refuses %j as a meal kind it does not know', async (mealKind) => {
    const { recordFood } = await recorder();

    const reply = await recordFood({ mealKind });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_MEAL_KIND', message: 'ไม่รู้จักชนิดค่ากินนี้' });
  });

  it.each(['MAIN_MEAL', 'SNACK_AND_DRINK', 'DESSERT', ''])(
    'refuses the meal kind %j on an expense of another category',
    async (mealKind) => {
      const { api, recordTravel } = await recorder();

      const reply = await recordTravel({ mealKind });

      expect(reply.status).toBe(400);
      expect(reply.body).toEqual({
        code: 'MEAL_KIND_NOT_ALLOWED',
        message: 'ชนิดค่ากินใช้ได้กับหมวดอาหารและเครื่องดื่มเท่านั้น',
      });
      expect((await api.get('/entries')).body.entries).toEqual([]);
    },
  );

  it.each([{}, { mealKind: null }])('records an expense of another category with no meal kind, given %j', async (fields) => {
    const { recordTravel } = await recorder();

    const reply = await recordTravel(fields);

    expect(reply.status).toBe(201);
    expect(reply.body.entry.mealKind).toBeNull();
  });
});
