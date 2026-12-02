import type { PrismaClient } from '@prisma/client';

export type MemberSlot = 1 | 2;

const SLOTS_BY_USERNAME: readonly MemberSlot[] = [1, 2];

export interface MemberWithSlot {
  id: string;
  displayName: string;
  slot: MemberSlot | null;
}

export async function householdMembersSeenBy(db: Pick<PrismaClient, 'member'>, viewerId: string): Promise<MemberWithSlot[]> {
  const byUsername = await db.member.findMany({ orderBy: { username: 'asc' }, select: { id: true, displayName: true } });
  const withSlots = byUsername.map((member, index) => ({ ...member, slot: SLOTS_BY_USERNAME[index] ?? null }));
  return [...withSlots.filter((member) => member.id === viewerId), ...withSlots.filter((member) => member.id !== viewerId)];
}
