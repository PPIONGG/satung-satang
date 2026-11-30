import { expect } from 'vitest';
import { createMember } from '../src/members/create-member';
import { client, type TestApp } from './harness';

/** A fictional account for tests. Never a real person or password. */
export const MEMBER = { username: 'member1', displayName: 'สมาชิก 1', password: 'fictional-pass-1234' };

/** Create MEMBER and return a client that has logged in as them. */
export async function loggedInClient(t: TestApp) {
  await createMember(t.db, MEMBER);
  const api = client(t.baseUrl);
  const reply = await api.post('/auth/login', { username: MEMBER.username, password: MEMBER.password });
  expect(reply.status).toBe(200);
  return api;
}
