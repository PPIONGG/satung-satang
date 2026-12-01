import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppConfig } from '../src/config';
import { loggedInClient } from './fixtures';
import { resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const clock = new TestClock(new Date('2026-12-01T03:00:00.000Z'));

describe('ปิด Secure ของ cookie สำหรับเทสต์เบราว์เซอร์บน http', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startTestApp({ clock, env: { SESSION_COOKIE_SECURE: 'false' } });
  });
  afterAll(() => t.close());
  beforeEach(async () => {
    await resetDatabase(t.db);
    clock.set(new Date('2026-12-01T03:00:00.000Z'));
  });

  it('hands out, renews and clears the session cookie without Secure, keeping HttpOnly and SameSite', async () => {
    const api = await loggedInClient(t);
    const login = await api.post('/auth/login', { username: 'member1', password: 'fictional-pass-1234' });
    clock.advanceDays(1);
    const renewal = await api.get('/auth/me');
    const logout = await api.post('/auth/logout');

    for (const cookie of [login.setCookies[0], renewal.setCookies[0], logout.setCookies[0]]) {
      expect(cookie).toMatch(/^satung_session=/);
      expect(cookie).not.toMatch(/; Secure/i);
      expect(cookie).toMatch(/; HttpOnly/i);
      expect(cookie).toMatch(/; SameSite=Lax/i);
    }
  });
});

describe('ค่า SESSION_COOKIE_SECURE', () => {
  const base = { DATABASE_URL: 'postgresql://example.invalid/db' };

  it('keeps the cookie Secure when the variable is not set, as on the VPS', () => {
    expect(AppConfig.fromEnv(base).sessionCookieSecure).toBe(true);
  });

  it('turns Secure off only for the exact word false', () => {
    expect(AppConfig.fromEnv({ ...base, SESSION_COOKIE_SECURE: 'false' }).sessionCookieSecure).toBe(false);
    expect(AppConfig.fromEnv({ ...base, SESSION_COOKIE_SECURE: 'true' }).sessionCookieSecure).toBe(true);
  });

  it('refuses to start on any other value, so a typo cannot quietly weaken the cookie', () => {
    for (const value of ['no', '0', 'FALSE', '']) {
      expect(() => AppConfig.fromEnv({ ...base, SESSION_COOKIE_SECURE: value })).toThrow('SESSION_COOKIE_SECURE');
    }
  });
});
