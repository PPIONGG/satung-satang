import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FOOD_AND_DRINKS_KEY } from '../src/categories/default-categories';
import { seedDefaultCategories } from '../src/categories/seed-default-categories';
import { householdOfTwo } from './fixtures';
import { resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const SECOND_OF_DECEMBER_IN_BANGKOK = new Date('2026-12-02T05:00:00.000Z');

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

interface Breakdown {
  member: { id: string };
  spentSatang: number;
  byMealKind: { mainMealSatang: number; snackAndDrinkSatang: number; unspecifiedSatang: number };
  bySharing: { sharedMealSatang: number; soloMealSatang: number };
}

async function household() {
  const { api, me, partner } = await householdOfTwo(t);
  await seedDefaultCategories(t.db);
  const food = await t.db.category.findUniqueOrThrow({ where: { key: FOOD_AND_DRINKS_KEY } });
  const travel = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'เดินทาง', sortOrder: 5 } });
  const meal = async (amount: string, mealKind: string, fields: Record<string, unknown> = {}) => {
    const reply = await api.post('/entries', { amount, categoryId: food.id, mealKind, title: 'มื้ออาหาร', ...fields });
    expect(reply.status).toBe(201);
    return reply.body.entry as { id: string };
  };
  const breakdowns = async (query = '') => {
    const rows = (await api.get(`/food-budget${query}`)).body.members as Breakdown[];
    return { mine: rows.find((row) => row.member.id === me.id)!, theirs: rows.find((row) => row.member.id === partner.id)! };
  };
  return { api, me, partner, food, travel, meal, breakdowns };
}

describe('แจกแจงค่ากิน', () => {
  it('splits what each member spent on food by meal kind and by shared or solo meals, counted from shares', async () => {
    const { api, me, partner, travel, meal, breakdowns } = await household();
    await meal('300', 'MAIN_MEAL', { splitMethod: 'HALF' });
    await meal('80', 'SNACK_AND_DRINK');
    await meal('450', 'MAIN_MEAL', { date: '2026-11-28' });
    await meal('100.01', 'SNACK_AND_DRINK', { splitMethod: 'HALF' });
    await meal('60', 'MAIN_MEAL', { soloMemberId: partner.id });
    await meal('200', 'MAIN_MEAL', {
      splitMethod: 'CUSTOM',
      shares: [
        { memberId: me.id, amount: '150' },
        { memberId: partner.id, amount: '50' },
      ],
    });
    await meal('999', 'MAIN_MEAL', { date: '2026-11-26', splitMethod: 'HALF' });
    await api.post('/entries', { amount: '700', categoryId: travel.id, title: 'ค่ารถ', splitMethod: 'HALF' });

    const { mine, theirs } = await breakdowns();

    expect(mine).toMatchObject({
      spentSatang: 88001,
      byMealKind: { mainMealSatang: 75000, snackAndDrinkSatang: 13001, unspecifiedSatang: 0 },
      bySharing: { sharedMealSatang: 35001, soloMealSatang: 53000 },
    });
    expect(theirs).toMatchObject({
      spentSatang: 31000,
      byMealKind: { mainMealSatang: 26000, snackAndDrinkSatang: 5000, unspecifiedSatang: 0 },
      bySharing: { sharedMealSatang: 25000, soloMealSatang: 6000 },
    });
  });

  it('answers zeroes for a member who spent nothing on food', async () => {
    const { meal, breakdowns } = await household();
    await meal('80', 'SNACK_AND_DRINK');

    expect((await breakdowns()).theirs).toMatchObject({
      spentSatang: 0,
      byMealKind: { mainMealSatang: 0, snackAndDrinkSatang: 0, unspecifiedSatang: 0 },
      bySharing: { sharedMealSatang: 0, soloMealSatang: 0 },
    });
  });

  it('keeps food spending recorded before meal kinds existed under its own line, so the lines still add up', async () => {
    const { meal, breakdowns } = await household();
    const legacy = await meal('40', 'MAIN_MEAL');
    await t.db.entry.update({ where: { id: legacy.id }, data: { mealKind: null } });
    await meal('60', 'MAIN_MEAL');

    expect((await breakdowns()).mine).toMatchObject({
      spentSatang: 10000,
      byMealKind: { mainMealSatang: 6000, snackAndDrinkSatang: 0, unspecifiedSatang: 4000 },
    });
  });

  it('breaks down the asked cycle only', async () => {
    const { meal, breakdowns } = await household();
    await meal('120', 'SNACK_AND_DRINK', { date: '2026-11-26', splitMethod: 'HALF' });
    await meal('80', 'MAIN_MEAL');

    expect((await breakdowns('?cycle=2026-11-26')).mine).toMatchObject({
      spentSatang: 6000,
      byMealKind: { mainMealSatang: 0, snackAndDrinkSatang: 6000, unspecifiedSatang: 0 },
      bySharing: { sharedMealSatang: 6000, soloMealSatang: 0 },
    });
  });
});
