import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { householdOfTwo, PARTNER } from './fixtures';
import { client, resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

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

async function household() {
  const { api } = await householdOfTwo(t);
  const travel = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'เดินทาง', sortOrder: 0 } });
  const record = async (title: string, date?: string) => {
    const reply = await api.post('/entries', { amount: '45', categoryId: travel.id, title, date });
    expect(reply.status).toBe(201);
  };
  const setStartDay = (cycleStartDay: unknown, as = api) => as.put('/settings/cycle-start-day', { cycleStartDay });
  const entries = async (query = '') => {
    const body = (await api.get(`/entries${query}`)).body;
    return { cycle: body.cycle, titles: (body.entries as { title: string }[]).map((entry) => entry.title) };
  };
  return { api, record, setStartDay, entries };
}

describe('วันเริ่มรอบ', () => {
  it('is the 27th until someone changes it', async () => {
    const { api } = await household();

    const reply = await api.get('/settings');

    expect(reply.status).toBe(200);
    expect(reply.body).toEqual({ cycleStartDay: 27 });
  });

  it('changes for the whole household, whoever sets it', async () => {
    const { setStartDay } = await household();
    const partnerApi = client(t.baseUrl);
    await partnerApi.post('/auth/login', { username: PARTNER.username, password: PARTNER.password });

    const first = await setStartDay(25, partnerApi);
    const second = await setStartDay(1);

    expect([first.status, second.status]).toEqual([200, 200]);
    expect(second.body).toEqual({ cycleStartDay: 1 });
    expect((await partnerApi.get('/settings')).body).toEqual({ cycleStartDay: 1 });
    expect(await t.db.householdSettings.count()).toBe(1);
  });

  it.each([1, 31])('accepts %i, the edge of the days a month can have', async (day) => {
    const { api, setStartDay } = await household();

    const reply = await setStartDay(day);

    expect(reply.status).toBe(200);
    expect((await api.get('/settings')).body).toEqual({ cycleStartDay: day });
  });

  it.each([0, 32, -1, 1.5, '25', 'abc', null, undefined, true, [25]])(
    'refuses %j as a day of the month and keeps the day that was set',
    async (day) => {
      const { api, setStartDay } = await household();
      await setStartDay(25);

      const reply = await setStartDay(day);

      expect(reply.status).toBe(400);
      expect(reply.body).toEqual({
        code: 'INVALID_CYCLE_START_DAY',
        message: 'วันเริ่มรอบต้องเป็นเลขวันของเดือน ตั้งแต่ 1 ถึง 31',
      });
      expect((await api.get('/settings')).body).toEqual({ cycleStartDay: 25 });
    },
  );

  it('is closed to visitors without a session', async () => {
    const { api } = await household();
    const visitor = client(t.baseUrl);

    const read = await visitor.get('/settings');
    const write = await visitor.put('/settings/cycle-start-day', { cycleStartDay: 5 });

    expect([read.status, write.status]).toEqual([401, 401]);
    expect((await api.get('/settings')).body).toEqual({ cycleStartDay: 27 });
  });
});

describe('หลังแก้วันเริ่มรอบ', () => {
  it('moves entries that were recorded before into the cycles of the new start day', async () => {
    const { record, setStartDay, entries } = await household();
    await record('วันที่ 26 พ.ย.', '2026-11-26');
    await record('วันนี้');

    const before = await entries();
    await setStartDay(25);
    const after = await entries();

    expect(before.cycle).toMatchObject({ start: '2026-11-27', end: '2026-12-24', days: 28 });
    expect(before.titles).toEqual(['วันนี้']);
    expect(after.cycle).toEqual({
      start: '2026-11-25',
      end: '2026-12-24',
      days: 30,
      namedAfter: '2026-12',
      previousStart: '2026-10-23',
      nextStart: '2026-12-25',
    });
    expect(after.titles).toEqual(['วันนี้', 'วันที่ 26 พ.ย.']);
  });

  it('recomputes cycles that have already ended', async () => {
    const { record, setStartDay, entries } = await household();
    await record('วันที่ 24 ต.ค.', '2026-10-24');

    const before = await entries('?cycle=2026-11-01');
    await setStartDay(25);
    const after = await entries('?cycle=2026-11-01');

    expect(before.cycle).toMatchObject({ start: '2026-10-27', end: '2026-11-26', days: 31 });
    expect(before.titles).toEqual([]);
    expect(after.cycle).toMatchObject({ start: '2026-10-23', end: '2026-11-24', days: 33, namedAfter: '2026-11' });
    expect(after.titles).toEqual(['วันที่ 24 ต.ค.']);
  });

  it('gives the dashboard, the food budget and the year summary the same new cycle', async () => {
    const { api, setStartDay } = await household();

    await setStartDay(25);

    const [dashboard, budget, year] = await Promise.all([
      api.get('/cycle-summary'),
      api.get('/food-budget'),
      api.get('/year-summary?year=2026'),
    ]);
    expect(dashboard.body.cycle).toMatchObject({ start: '2026-11-25', end: '2026-12-24' });
    expect(dashboard.body.daysCounted).toBe(8);
    expect(budget.body.cycle).toMatchObject({ start: '2026-11-25', end: '2026-12-24' });
    expect(year.body.cycles[11].cycle).toMatchObject({ start: '2026-11-25', end: '2026-12-24', namedAfter: '2026-12' });
  });

  it('starts the cycle on the last day of a month shorter than the start day', async () => {
    const { setStartDay, entries } = await household();

    await setStartDay(31);

    expect((await entries()).cycle).toMatchObject({ start: '2026-11-30', end: '2026-12-30', namedAfter: '2026-12' });
  });

  it('shows the year of the current cycle under the new start day when no year is asked', async () => {
    const { api, setStartDay } = await household();
    clock.set(new Date('2026-12-26T05:00:00.000Z'));

    const before = (await api.get('/year-summary')).body.year;
    await setStartDay(28);
    const after = (await api.get('/year-summary')).body.year;

    expect([before, after]).toEqual([2027, 2026]);
  });
});
