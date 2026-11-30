import type { PrismaClient } from '@prisma/client';
import { type CurrentMember, toCurrentMember } from './member';
import { decoyHashForUnknownMember, verifyPassword } from './password';

export async function authenticate(
  db: Pick<PrismaClient, 'member'>,
  username: string,
  password: string,
): Promise<CurrentMember | null> {
  const member = await db.member.findUnique({ where: { username: username.trim() } });
  const hashToCheck = member?.passwordHash ?? (await decoyHashForUnknownMember());
  const passwordOk = await verifyPassword(password, hashToCheck);
  return member && passwordOk ? toCurrentMember(member) : null;
}
