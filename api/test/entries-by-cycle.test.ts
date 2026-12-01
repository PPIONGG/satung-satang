import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { householdOfTwo } from './fixtures';
import { client, resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const SECOND_OF_DECEMBER_IN_BANGKOK = new Date('2026-12-02T05:00:00.000Z');
const DECEMBER_CYCLE = {
  start: '2026-11-27',
  end: '2026-12-24',
  days: 28,
  namedAfter: '2026-12',
  previousStart: '2026-10-27',
  nextStart: '2026-12-25',
};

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
  const titles = async (query = '') =>
    ((await api.get(`/entries${query}`)).body.entries as { title: string }[]).map((entry) => entry.title);
  return { api, record, titles };
}

describe('รายการของรอบบัญชีปัจจุบัน', () => {
  it('answers the current cycle with its dates, length, name and neighbours', async () => {
    const { api } = await household();

    const reply = await api.get('/entries');

    expect(reply.status).toBe(200);
    expect(reply.body.cycle).toEqual(DECEMBER_CYCLE);
  });

  it('lists entries dated on the first and last day of the cycle, and leaves out the days on either side', async () => {
    const { record, titles } = await household();
    await record('วันก่อนรอบเริ่ม', '2026-11-26');
    await record('วันแรกของรอบ', '2026-11-27');
    await record('วันนี้');

    expect(await titles()).toEqual(['วันนี้', 'วันแรกของรอบ']);

    clock.set(new Date('2026-12-26T05:00:00.000Z'));
    await record('วันสุดท้ายของรอบ', '2026-12-24');
    await record('วันแรกของรอบถัดไป', '2026-12-25');

    expect(await titles('?cycle=2026-12-10')).toEqual(['วันสุดท้ายของรอบ', 'วันนี้', 'วันแรกของรอบ']);
    expect(await titles()).toEqual(['วันแรกของรอบถัดไป']);
  });

  it('puts an entry recorded just after midnight in Thailand in the cycle that starts that day', async () => {
    const { api, record, titles } = await household();
    clock.set(new Date('2026-12-24T17:30:00.000Z'));

    await record('ข้าวต้มรอบดึก');

    expect((await api.get('/entries')).body.cycle.start).toBe('2026-12-25');
    expect(await titles()).toEqual(['ข้าวต้มรอบดึก']);
    expect(await titles('?cycle=2026-12-24')).toEqual([]);
  });
});

describe('ดูรอบบัญชีอื่น', () => {
  it('answers the cycle that holds the asked date, with the entries of that cycle only', async () => {
    const { api, record } = await household();
    await record('ค่ารถเดือนพฤศจิกายน', '2026-11-10');
    await record('ค่ารถเดือนธันวาคม');

    const reply = await api.get(`/entries?cycle=${DECEMBER_CYCLE.previousStart}`);

    expect(reply.body.cycle).toEqual({
      start: '2026-10-27',
      end: '2026-11-26',
      days: 31,
      namedAfter: '2026-11',
      previousStart: '2026-09-25',
      nextStart: '2026-11-27',
    });
    expect(reply.body.entries.map((entry: { title: string }) => entry.title)).toEqual(['ค่ารถเดือนพฤศจิกายน']);
  });

  it('answers a cycle that has not started yet, with no entries', async () => {
    const { api } = await household();

    const reply = await api.get(`/entries?cycle=${DECEMBER_CYCLE.nextStart}`);

    expect(reply.status).toBe(200);
    expect(reply.body.cycle).toMatchObject({ start: '2026-12-25', end: '2027-01-26', namedAfter: '2027-01' });
    expect(reply.body.entries).toEqual([]);
  });

  it.each(['2026-02-30', '2026-13-01', 'december', '26-12-02', ''])('refuses %j as the date of a cycle', async (cycle) => {
    const { api } = await household();

    const reply = await api.get(`/entries?cycle=${cycle}`);

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_DATE', message: 'วันที่ไม่ถูกต้อง' });
  });

  it('is closed to visitors without a session', async () => {
    const reply = await client(t.baseUrl).get('/entries?cycle=2026-12-02');

    expect(reply.status).toBe(401);
  });
});
