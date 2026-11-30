import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createMember } from '../src/members/create-member';
import { loggedInClient, MEMBER } from './fixtures';
import { client, resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const clock = new TestClock(new Date('2026-12-01T03:00:00.000Z'));
let t: TestApp;

beforeAll(async () => {
  t = await startTestApp({ clock });
});
afterAll(() => t.close());
beforeEach(async () => {
  await resetDatabase(t.db);
  clock.set(new Date('2026-12-01T03:00:00.000Z'));
});

describe('เข้าระบบ', () => {
  it('logs a member created by the server-side command in, with a session cookie that only travels over HTTPS', async () => {
    await createMember(t.db, MEMBER);
    const api = client(t.baseUrl);

    const reply = await api.post('/auth/login', { username: 'member1', password: MEMBER.password });

    expect(reply.status).toBe(200);
    expect(reply.body.member).toMatchObject({ username: 'member1', displayName: 'สมาชิก 1' });
    expect(reply.setCookies).toHaveLength(1);
    const cookie = reply.setCookies[0];
    expect(cookie).toMatch(/^satung_session=[A-Za-z0-9_-]{40,};/);
    expect(cookie).toMatch(/; HttpOnly/i);
    expect(cookie).toMatch(/; Secure/i);
    expect(cookie).toMatch(/; SameSite=Lax/i);
    expect(cookie).toMatch(/; Path=\//i);
    expect(cookie).toMatch(/; Max-Age=2592000/i); // 30 days
  });

  it('refuses to create an account with a blank field, saying which one in Thai', async () => {
    await expect(createMember(t.db, { ...MEMBER, username: '   ' })).rejects.toThrow('กรอกชื่อผู้ใช้');
    await expect(createMember(t.db, { ...MEMBER, displayName: '' })).rejects.toThrow('กรอกชื่อที่แสดง');
    await expect(createMember(t.db, { ...MEMBER, password: '' })).rejects.toThrow('กรอกรหัสผ่าน');

    const login = await client(t.baseUrl).post('/auth/login', { username: 'member1', password: MEMBER.password });
    expect(login.status).toBe(401);
  });

  it('stores the password as an argon2id hash, never as the password itself', async () => {
    await createMember(t.db, MEMBER);

    // The storage format is the requirement itself (ADR 0006), so this one check reads the row.
    const row = await t.db.member.findUniqueOrThrow({ where: { username: 'member1' } });

    expect(row.passwordHash).toMatch(/^\$argon2id\$/);
    expect(row.passwordHash).not.toContain(MEMBER.password);
  });

  it('turns away a wrong password and an unknown username with the same Thai message, and no cookie', async () => {
    await createMember(t.db, MEMBER);
    const api = client(t.baseUrl);

    const wrongPassword = await api.post('/auth/login', { username: 'member1', password: 'not-it' });
    const unknownUser = await api.post('/auth/login', { username: 'nobody', password: MEMBER.password });

    for (const reply of [wrongPassword, unknownUser]) {
      expect(reply.status).toBe(401);
      expect(reply.body).toEqual({
        code: 'INVALID_CREDENTIALS',
        message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง',
      });
      expect(reply.setCookies).toEqual([]);
    }
  });

  it('ignores a login posted as an HTML form, so another site cannot log a member in behind their back', async () => {
    await createMember(t.db, MEMBER);

    // A cross-site <form method=POST> can only send form encodings; JSON needs a CORS preflight.
    const reply = await fetch(`${t.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ username: MEMBER.username, password: MEMBER.password }).toString(),
    });

    expect(reply.status).toBe(400);
    expect(reply.headers.getSetCookie()).toEqual([]);
  });

  it('accepts a username typed with spaces around it, as phone keyboards often add one', async () => {
    await createMember(t.db, { ...MEMBER, username: ' member1  ' });

    const reply = await client(t.baseUrl).post('/auth/login', {
      username: 'member1 ',
      password: MEMBER.password,
    });

    expect(reply.status).toBe(200);
    expect(reply.body.member.username).toBe('member1');
  });

  it('asks for both fields in Thai when the username or password is missing', async () => {
    const api = client(t.baseUrl);

    const noPassword = await api.post('/auth/login', { username: 'member1' });
    const blankUsername = await api.post('/auth/login', { username: '  ', password: 'x' });

    for (const reply of [noPassword, blankUsername]) {
      expect(reply.status).toBe(400);
      expect(reply.body).toEqual({ code: 'MISSING_CREDENTIALS', message: 'กรอกชื่อผู้ใช้และรหัสผ่าน' });
    }
  });
});

const loggedIn = () => loggedInClient(t);

const NOT_LOGGED_IN = { code: 'NOT_LOGGED_IN', message: 'เข้าระบบก่อน แล้วลองอีกครั้ง' };

describe('ทุกเส้นทางต้องมี session', () => {
  it('turns away requests without a session on every route except logging in', async () => {
    const api = client(t.baseUrl);

    for (const reply of [await api.get('/auth/me'), await api.get('/status')]) {
      expect(reply.status).toBe(401);
      expect(reply.body).toEqual(NOT_LOGGED_IN);
    }
  });

  it('turns away a session token the server never issued', async () => {
    await createMember(t.db, MEMBER);
    const api = client(t.baseUrl);
    api.setCookie('satung_session', 'made-up-token-made-up-token-made-up-token-123');

    const reply = await api.get('/auth/me');

    expect(reply.status).toBe(401);
    expect(reply.body).toEqual(NOT_LOGGED_IN);
  });

  it('lets a logged-in member through and says who they are', async () => {
    const api = await loggedIn();

    const me = await api.get('/auth/me');
    const status = await api.get('/status');

    expect(me.status).toBe(200);
    expect(me.body.member).toMatchObject({ username: 'member1', displayName: 'สมาชิก 1' });
    expect(status.status).toBe(200);
  });
});

describe('อายุของ session', () => {
  const ONE_MINUTE_IN_DAYS = 1 / (24 * 60);

  it('ends a session left unused for 30 days', async () => {
    const api = await loggedIn();

    clock.advanceDays(29);
    const after29Days = await api.get('/auth/me');
    clock.advanceDays(30 + ONE_MINUTE_IN_DAYS);
    const after30DaysUnused = await api.get('/auth/me');

    expect(after29Days.status).toBe(200);
    expect(after30DaysUnused.status).toBe(401);
    expect(after30DaysUnused.body).toEqual(NOT_LOGGED_IN);
  });

  it('starts the 30 days again on every use, and hands the browser a fresh 30-day cookie', async () => {
    const api = await loggedIn();

    // Used every 29 days, the session outlives its first 30 days twice over.
    clock.advanceDays(29);
    const firstUse = await api.get('/auth/me');
    clock.advanceDays(29);
    const secondUse = await api.get('/auth/me');
    clock.advanceDays(29);
    const thirdUse = await api.get('/auth/me');

    expect([firstUse.status, secondUse.status, thirdUse.status]).toEqual([200, 200, 200]);
    expect(thirdUse.setCookies).toHaveLength(1);
    expect(thirdUse.setCookies[0]).toMatch(/^satung_session=[A-Za-z0-9_-]{40,};/);
    expect(thirdUse.setCookies[0]).toMatch(/; Max-Age=2592000/i);
    expect(thirdUse.setCookies[0]).toMatch(/; HttpOnly/i);
    expect(thirdUse.setCookies[0]).toMatch(/; Secure/i);
  });
});

describe('ไม่มีการสมัครสมาชิก', () => {
  it('has no sign-up route, logged in or not', async () => {
    const outsider = client(t.baseUrl);
    const member = await loggedIn();
    const newAccount = { username: 'outsider', displayName: 'คนนอก', password: 'fictional-pass-5678' };

    for (const api of [outsider, member]) {
      for (const path of ['/auth/register', '/auth/signup', '/members']) {
        expect((await api.post(path, newAccount)).status).toBe(404);
      }
    }
    const outsiderLogin = await outsider.post('/auth/login', newAccount);
    expect(outsiderLogin.status).toBe(401);
  });
});

describe('ออกจากระบบ', () => {
  it('ends the session on the server, so even a saved copy of the old cookie no longer works', async () => {
    const api = await loggedIn();
    const savedCopy = client(t.baseUrl);
    for (const [name, value] of api.cookies()) savedCopy.setCookie(name, value);

    const logout = await api.post('/auth/logout');

    expect(logout.status).toBe(204);
    expect(logout.setCookies).toHaveLength(1);
    expect(logout.setCookies[0]).toMatch(/^satung_session=;/);
    expect((await api.get('/auth/me')).status).toBe(401);
    const replay = await savedCopy.get('/auth/me');
    expect(replay.status).toBe(401);
    expect(replay.body).toEqual(NOT_LOGGED_IN);
  });

  it('needs a session to log out', async () => {
    const reply = await client(t.baseUrl).post('/auth/logout');

    expect(reply.status).toBe(401);
    expect(reply.body).toEqual(NOT_LOGGED_IN);
  });
});
