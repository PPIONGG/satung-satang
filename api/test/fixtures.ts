import { expect } from 'vitest';
import { createMember } from '../src/members/create-member';
import { client, type TestApp } from './harness';

export const MEMBER = { username: 'member1', displayName: 'สมาชิก 1', password: 'fictional-pass-1234' };

export async function loggedInClient(t: TestApp) {
  await createMember(t.db, MEMBER);
  const api = client(t.baseUrl);
  const reply = await api.post('/auth/login', { username: MEMBER.username, password: MEMBER.password });
  expect(reply.status).toBe(200);
  return api;
}

export const PARTNER = { username: 'member2', displayName: 'สมาชิก 2', password: 'fictional-pass-5678' };

export async function loggedInAs(t: TestApp, account: { username: string; password: string }) {
  const api = client(t.baseUrl);
  const reply = await api.post('/auth/login', { username: account.username, password: account.password });
  expect(reply.status).toBe(200);
  return api;
}

export async function householdOfTwo(t: TestApp) {
  const api = await loggedInClient(t);
  const me = (await api.get('/auth/me')).body.member as { id: string; displayName: string };
  const partner = await createMember(t.db, PARTNER);
  return { api, me, partner };
}
