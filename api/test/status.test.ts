import { afterEach, describe, expect, it } from 'vitest';
import { client, startTestApp, TestClock, type TestApp } from './harness';

let t: TestApp | undefined;
afterEach(async () => {
  await t?.close();
  t = undefined;
});

describe('สถานะของระบบ', () => {
  it('reports the database as reachable, with the version PostgreSQL itself reports', async () => {
    t = await startTestApp();

    const reply = await client(t.baseUrl).get('/status');

    expect(reply.status).toBe(200);
    expect(reply.body.database.status).toBe('ok');
    expect(reply.body.database.version).toMatch(/^PostgreSQL \d+/);
  });

  it('answers with the time the clock is set to, and the date in Thailand at that moment', async () => {
    // 17:30 UTC on 31 Dec is already 00:30 on 1 Jan in Thailand (UTC+7).
    const clock = new TestClock(new Date('2026-12-31T17:30:00.000Z'));
    t = await startTestApp({ clock });
    const api = client(t.baseUrl);

    const newYear = await api.get('/status');
    clock.set(new Date('2027-01-01T16:59:59.000Z'));
    const lastSecondOfNewYearsDay = await api.get('/status');

    expect(newYear.body.now).toBe('2026-12-31T17:30:00.000Z');
    expect(newYear.body.today).toBe('2027-01-01');
    expect(lastSecondOfNewYearsDay.body.today).toBe('2027-01-01');
  });

  it('reports the database as down with 503 when PostgreSQL cannot be reached', async () => {
    // Nothing listens on port 1, so every connection is refused at once.
    t = await startTestApp({
      env: { DATABASE_URL: 'postgresql://nobody:nothing@127.0.0.1:1/missing' },
    });

    const reply = await client(t.baseUrl).get('/status');

    expect(reply.status).toBe(503);
    expect(reply.body.database).toEqual({ status: 'down' });
  });
});
