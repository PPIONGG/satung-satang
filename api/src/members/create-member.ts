import type { PrismaClient } from '@prisma/client';
import { type CurrentMember, toCurrentMember } from './member';
import { hashPassword } from './password';

export interface NewMember {
  username: string;
  displayName: string;
  password: string;
}

/**
 * Create a member account. This is the only way an account comes to exist:
 * there is no sign-up page or API (ADR 0006). Run it through src/cli/create-member.ts,
 * which prints these Thai errors as they are.
 */
export async function createMember(db: Pick<PrismaClient, 'member'>, input: NewMember): Promise<CurrentMember> {
  const username = input.username.trim();
  const displayName = input.displayName.trim();
  if (!username) throw new Error('กรอกชื่อผู้ใช้');
  if (!displayName) throw new Error('กรอกชื่อที่แสดง');
  if (!input.password) throw new Error('กรอกรหัสผ่าน');

  const member = await db.member.create({
    data: { username, displayName, passwordHash: await hashPassword(input.password) },
  });
  return toCurrentMember(member);
}
