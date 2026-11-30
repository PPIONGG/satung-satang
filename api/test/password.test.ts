import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createMember } from '../src/members/create-member';
import { MEMBER } from './fixtures';
import { client, resetDatabase, startTestApp, TestClock, type TestApp } from './harness';

const START = new Date('2026-12-01T03:00:00.000Z');
const clock = new TestClock(START);
let t: TestApp;

beforeAll(async () => {
  t = await startTestApp({ clock });
});
afterAll(() => t.close());
beforeEach(async () => {
  await resetDatabase(t.db);
  clock.set(START);
});

function advanceMinutes(minutes: number) {
  clock.advanceDays(minutes / (24 * 60));
}

function login(password: string, username = MEMBER.username) {
  return client(t.baseUrl).post('/auth/login', { username, password });
}

async function failLogins(times: number, username = MEMBER.username) {
  for (let i = 0; i < times; i++) {
    expect((await login('wrong-guess', username)).status).toBe(401);
  }
}

const LOCKED_FOR_15_MINUTES = {
  code: 'TOO_MANY_ATTEMPTS',
  message: 'ลองรหัสผ่านผิดหลายครั้งเกินไป ลองใหม่ได้ในอีก 15 นาที',
};

describe('จำกัดการลองรหัสผ่านผิด', () => {
  it('turns away even the right password after 5 wrong ones, without a session cookie', async () => {
    await createMember(t.db, MEMBER);
    await failLogins(5);

    const reply = await login(MEMBER.password);

    expect(reply.status).toBe(429);
    expect(reply.body).toEqual(LOCKED_FOR_15_MINUTES);
    expect(reply.setCookies).toEqual([]);
  });

  it('lets the member in after 4 wrong passwords, and starts counting again from zero', async () => {
    await createMember(t.db, MEMBER);

    await failLogins(4);
    const afterFour = await login(MEMBER.password);
    await failLogins(4);
    const afterFourMore = await login(MEMBER.password);

    expect(afterFour.status).toBe(200);
    expect(afterFourMore.status).toBe(200);
  });

  it('lifts the lock 15 minutes after the fifth wrong password, counting the minutes down in the message', async () => {
    await createMember(t.db, MEMBER);
    await failLogins(5);

    advanceMinutes(10);
    const tenMinutesLater = await login(MEMBER.password);
    advanceMinutes(4.99);
    const justBeforeTheEnd = await login(MEMBER.password);
    advanceMinutes(0.01);
    const fifteenMinutesLater = await login(MEMBER.password);

    expect(tenMinutesLater.status).toBe(429);
    expect(tenMinutesLater.body.message).toBe('ลองรหัสผ่านผิดหลายครั้งเกินไป ลองใหม่ได้ในอีก 5 นาที');
    expect(justBeforeTheEnd.status).toBe(429);
    expect(justBeforeTheEnd.body.message).toBe('ลองรหัสผ่านผิดหลายครั้งเกินไป ลองใหม่ได้ในอีก 1 นาที');
    expect(fifteenMinutesLater.status).toBe(200);
  });

  it('gives a fresh 5 tries once a lock has ended', async () => {
    await createMember(t.db, MEMBER);
    await failLogins(5);
    advanceMinutes(15);

    await failLogins(4);
    const fifthTry = await login(MEMBER.password);

    expect(fifthTry.status).toBe(200);
  });

  it('forgets wrong passwords older than 15 minutes', async () => {
    await createMember(t.db, MEMBER);

    await failLogins(4);
    advanceMinutes(16);
    await failLogins(4);
    const reply = await login(MEMBER.password);

    expect(reply.status).toBe(200);
  });

  it('locks a username that does not exist the same way, so the lock cannot reveal which usernames are real', async () => {
    await failLogins(5, 'nobody');

    const reply = await login('anything', 'nobody');

    expect(reply.status).toBe(429);
    expect(reply.body).toEqual(LOCKED_FOR_15_MINUTES);
  });

  it('counts the username as typed with spaces around it, as login does', async () => {
    await createMember(t.db, MEMBER);
    await failLogins(5, ' member1 ');

    const reply = await login(MEMBER.password);

    expect(reply.status).toBe(429);
  });

  it('leaves other members free to log in while one is locked', async () => {
    await createMember(t.db, MEMBER);
    const otherMember = { username: 'member2', displayName: 'สมาชิก 2', password: 'fictional-pass-5678' };
    await createMember(t.db, otherMember);
    await failLogins(5);

    const reply = await login(otherMember.password, otherMember.username);

    expect(reply.status).toBe(200);
  });

  it('turns away a very long made-up username like any other wrong login, and still locks it', async () => {
    const longUsername = randomBytes(6000).toString('base64');

    await failLogins(5, longUsername);
    const reply = await login('anything', longUsername);

    expect(reply.status).toBe(429);
  });

  it('never stores what was typed as the username, in case someone types their password there by mistake', async () => {
    await failLogins(1, MEMBER.password);

    const rows = await t.db.loginThrottle.findMany();
    expect(JSON.stringify(rows)).not.toContain(MEMBER.password);
    expect(rows).toHaveLength(1);
  });

  it('clears out records of past wrong guesses once they no longer count, so guessed usernames do not pile up', async () => {
    for (const username of ['guess-a', 'guess-b', 'guess-c']) await failLogins(1, username);
    await failLogins(5, 'guess-locked');

    advanceMinutes(16);
    await failLogins(1, 'guess-new');

    expect(await t.db.loginThrottle.count()).toBe(1);
  });

  it('allows no more than 5 guesses even when they all arrive at once', async () => {
    await createMember(t.db, MEMBER);

    const guesses = await Promise.all(Array.from({ length: 12 }, () => login('wrong-guess')));
    const afterwards = await login(MEMBER.password);

    expect(guesses.filter((reply) => reply.status === 401)).toHaveLength(5);
    expect(guesses.filter((reply) => reply.status === 429)).toHaveLength(7);
    expect(afterwards.status).toBe(429);
  });
});

const NEW_PASSWORD = 'fictional-new-pass-9876';

async function loggedInDevice() {
  const api = client(t.baseUrl);
  expect((await api.post('/auth/login', { username: MEMBER.username, password: MEMBER.password })).status).toBe(200);
  return api;
}

describe('เปลี่ยนรหัสผ่าน', () => {
  it('swaps the password when the current one is right: the old one stops working and the new one logs in', async () => {
    await createMember(t.db, MEMBER);
    const phone = await loggedInDevice();

    const change = await phone.post('/auth/password', { currentPassword: MEMBER.password, newPassword: NEW_PASSWORD });

    expect(change.status).toBe(204);
    expect((await login(MEMBER.password)).status).toBe(401);
    expect((await login(NEW_PASSWORD)).status).toBe(200);
  });

  it('keeps the device that changed the password logged in and logs every other device out', async () => {
    await createMember(t.db, MEMBER);
    const phone = await loggedInDevice();
    const laptop = await loggedInDevice();

    await phone.post('/auth/password', { currentPassword: MEMBER.password, newPassword: NEW_PASSWORD });

    expect((await phone.get('/auth/me')).status).toBe(200);
    expect((await laptop.get('/auth/me')).status).toBe(401);
  });

  it('refuses a wrong current password in Thai and keeps the old password', async () => {
    await createMember(t.db, MEMBER);
    const phone = await loggedInDevice();

    const change = await phone.post('/auth/password', { currentPassword: 'wrong-guess', newPassword: NEW_PASSWORD });

    expect(change.status).toBe(400);
    expect(change.body).toEqual({ code: 'WRONG_CURRENT_PASSWORD', message: 'รหัสผ่านเดิมไม่ถูกต้อง' });
    expect((await login(NEW_PASSWORD)).status).toBe(401);
    expect((await login(MEMBER.password)).status).toBe(200);
  });

  it('needs a new password of 8 to 128 characters, saying so in Thai', async () => {
    await createMember(t.db, MEMBER);
    const phone = await loggedInDevice();
    const change = (newPassword: string) =>
      phone.post('/auth/password', { currentPassword: MEMBER.password, newPassword });

    const tooShort = await change('1234567');
    const tooLong = await change('a'.repeat(129));

    expect(tooShort.status).toBe(400);
    expect(tooShort.body).toEqual({ code: 'PASSWORD_TOO_SHORT', message: 'รหัสผ่านใหม่ต้องยาวอย่างน้อย 8 ตัวอักษร' });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body).toEqual({ code: 'PASSWORD_TOO_LONG', message: 'รหัสผ่านใหม่ยาวได้ไม่เกิน 128 ตัวอักษร' });
    expect((await login(MEMBER.password)).status).toBe(200);
  });

  it('accepts a new password of exactly 8 and exactly 128 characters, counting a Thai or emoji character as one', async () => {
    await createMember(t.db, MEMBER);
    const phone = await loggedInDevice();
    const eightThai = 'รหัสผ่านใหม่ดี'.slice(0, 8);
    const longest = '🔑'.repeat(128);

    const first = await phone.post('/auth/password', { currentPassword: MEMBER.password, newPassword: eightThai });
    const second = await phone.post('/auth/password', { currentPassword: eightThai, newPassword: longest });

    expect(first.status).toBe(204);
    expect(second.status).toBe(204);
    expect((await login(longest)).status).toBe(200);
  });

  it('asks for both passwords in Thai when one is missing', async () => {
    await createMember(t.db, MEMBER);
    const phone = await loggedInDevice();

    const replies = [
      await phone.post('/auth/password', { newPassword: NEW_PASSWORD }),
      await phone.post('/auth/password', { currentPassword: '', newPassword: NEW_PASSWORD }),
      await phone.post('/auth/password', { currentPassword: 12345678, newPassword: NEW_PASSWORD }),
      await phone.post('/auth/password', { currentPassword: MEMBER.password, newPassword: '' }),
      await phone.post('/auth/password', { currentPassword: MEMBER.password, newPassword: 123456789 }),
    ];

    for (const reply of replies) {
      expect(reply.status).toBe(400);
      expect(reply.body).toEqual({ code: 'MISSING_PASSWORDS', message: 'กรอกรหัสผ่านเดิมและรหัสผ่านใหม่' });
    }
  });

  it('counts wrong current passwords toward the same lock as logging in', async () => {
    await createMember(t.db, MEMBER);
    const phone = await loggedInDevice();
    for (let i = 0; i < 5; i++) {
      const wrong = await phone.post('/auth/password', { currentPassword: 'wrong-guess', newPassword: NEW_PASSWORD });
      expect(wrong.status).toBe(400);
    }

    const rightCurrent = await phone.post('/auth/password', {
      currentPassword: MEMBER.password,
      newPassword: NEW_PASSWORD,
    });
    const loginMeanwhile = await login(MEMBER.password);

    expect(rightCurrent.status).toBe(429);
    expect(rightCurrent.body).toEqual(LOCKED_FOR_15_MINUTES);
    expect(loginMeanwhile.status).toBe(429);
    expect((await phone.get('/auth/me')).status).toBe(200);
  });

  it('needs a session to change a password', async () => {
    await createMember(t.db, MEMBER);

    const reply = await client(t.baseUrl).post('/auth/password', {
      currentPassword: MEMBER.password,
      newPassword: NEW_PASSWORD,
    });

    expect(reply.status).toBe(401);
    expect((await login(MEMBER.password)).status).toBe(200);
  });
});
