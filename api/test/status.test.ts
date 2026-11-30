import { afterEach, describe, expect, it } from 'vitest';
import { SESSION_COOKIE } from '../src/auth/session-cookie';
import { loggedInClient } from './fixtures';
import { client, resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

let t: TestApp | undefined;
afterEach(async () => {
  await t?.close();
  t = undefined;
});

const NOTHING_LISTENS_ON_PORT_1 = 'postgresql://nobody:nothing@127.0.0.1:1/missing';

function clientThatMakesTheApiLookUpItsSession(baseUrl: string) {
  const api = client(baseUrl);
  api.setCookie(SESSION_COOKIE, 'unchecked-token-unchecked-token-unchecked-token');
  return api;
}

async function start(options: Parameters<typeof startTestApp>[0] = {}) {
  t = await startTestApp(options);
  await resetDatabase(t.db);
  return t;
}

describe('สถานะของระบบ', () => {
  it('reports the database as reachable, with the version PostgreSQL itself reports', async () => {
    const api = await loggedInClient(await start());

    const reply = await api.get('/status');

    expect(reply.status).toBe(200);
    expect(reply.body.database.status).toBe('ok');
    expect(reply.body.database.version).toMatch(/^PostgreSQL \d+/);
  });

  it('answers with the time the clock is set to, and the date in Thailand at that moment', async () => {
    const clock = new TestClock(new Date('2026-12-31T17:30:00.000Z'));
    const api = await loggedInClient(await start({ clock }));

    const newYear = await api.get('/status');
    clock.set(new Date('2027-01-01T16:59:59.000Z'));
    const lastSecondOfNewYearsDay = await api.get('/status');

    expect(newYear.body.now).toBe('2026-12-31T17:30:00.000Z');
    expect(newYear.body.today).toBe('2027-01-01');
    expect(lastSecondOfNewYearsDay.body.today).toBe('2027-01-01');
  });

  it('answers 503 with a Thai message when PostgreSQL cannot be reached', async () => {
    t = await startTestApp({ env: { DATABASE_URL: NOTHING_LISTENS_ON_PORT_1 } });
    const api = clientThatMakesTheApiLookUpItsSession(t.baseUrl);

    const reply = await api.get('/status');

    expect(reply.status).toBe(503);
    expect(reply.body).toEqual({
      code: 'DATABASE_DOWN',
      message: 'ระบบยังเชื่อมต่อฐานข้อมูลไม่ได้ ลองใหม่อีกครั้ง',
    });
  });
});
