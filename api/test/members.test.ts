import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { householdOfTwo, loggedInAs, MEMBER, PARTNER } from './fixtures';
import { client, resetDatabase, startTestApp, type TestApp } from './harness';

let t: TestApp;

beforeAll(async () => {
  t = await startTestApp();
});
afterAll(() => t.close());
beforeEach(() => resetDatabase(t.db));

describe('สมาชิกของบ้าน', () => {
  it('lists every member of the household by id, display name and slot only', async () => {
    const { api, me, partner } = await householdOfTwo(t);

    const reply = await api.get('/members');

    expect(reply.status).toBe(200);
    expect(reply.body).toEqual({
      members: [
        { id: me.id, displayName: MEMBER.displayName, slot: 1 },
        { id: partner.id, displayName: PARTNER.displayName, slot: 2 },
      ],
    });
  });

  it('lists the member who is logged in first, and keeps the slot of each member', async () => {
    const { me, partner } = await householdOfTwo(t);
    const partnerApi = await loggedInAs(t, PARTNER);

    const reply = await partnerApi.get('/members');

    expect(reply.body.members).toEqual([
      { id: partner.id, displayName: PARTNER.displayName, slot: 2 },
      { id: me.id, displayName: MEMBER.displayName, slot: 1 },
    ]);
  });

  it('is closed to visitors without a session', async () => {
    await householdOfTwo(t);

    const reply = await client(t.baseUrl).get('/members');

    expect(reply.status).toBe(401);
    expect(reply.body.members).toBeUndefined();
  });
});
