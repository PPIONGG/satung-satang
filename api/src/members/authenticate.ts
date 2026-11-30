import type { PrismaClient } from '@prisma/client';
import { type CurrentMember, toCurrentMember } from './member';
import { hashForUnknownMember, verifyPassword } from './password';

/**
 * The member with this username and password, or null. An unknown username
 * still costs one password check, so it takes as long as a wrong password and
 * the reply does not reveal which usernames exist.
 */
export async function authenticate(
  db: Pick<PrismaClient, 'member'>,
  username: string,
  password: string,
): Promise<CurrentMember | null> {
  const member = await db.member.findUnique({ where: { username: username.trim() } });
  const passwordOk = await verifyPassword(password, member?.passwordHash ?? (await hashForUnknownMember()));
  return member && passwordOk ? toCurrentMember(member) : null;
}
