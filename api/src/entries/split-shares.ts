import type { PrismaClient, SplitMethod } from '@prisma/client';
import { ApiError } from '../api-error';
import type { CurrentMember } from '../members/member';
import { parseBahtAmount } from '../money';

type MemberDb = Pick<PrismaClient, 'member'>;

export interface ShareOfMember {
  memberId: string;
  amountSatang: number;
}

export interface Split {
  splitMethod: SplitMethod;
  shares: ShareOfMember[];
}

export async function splitExpense(
  db: MemberDb,
  recorder: CurrentMember,
  totalSatang: number,
  body: Record<string, unknown>,
): Promise<Split> {
  const splitMethod = body.splitMethod === undefined ? 'SOLO' : body.splitMethod;
  const memberIds = (await db.member.findMany({ select: { id: true } })).map((member) => member.id);
  if (splitMethod === 'SOLO') {
    const owner = body.soloMemberId === undefined ? recorder.id : body.soloMemberId;
    const ownerId = memberIds.find((id) => id === owner);
    if (ownerId === undefined) {
      throw new ApiError(400, 'MEMBER_NOT_FOUND', 'ไม่พบสมาชิกคนนี้');
    }
    return { splitMethod, shares: [{ memberId: ownerId, amountSatang: totalSatang }] };
  }
  if (splitMethod === 'HALF') {
    return { splitMethod, shares: halves(totalSatang, recorder.id, otherMemberOfTwo(memberIds, recorder.id)) };
  }
  if (splitMethod === 'CUSTOM') {
    otherMemberOfTwo(memberIds, recorder.id);
    return { splitMethod, shares: customShares(totalSatang, memberIds, body.shares) };
  }
  throw new ApiError(400, 'INVALID_SPLIT_METHOD', 'ไม่รู้จักวิธีแบ่งนี้');
}

function otherMemberOfTwo(memberIds: string[], recorderId: string): string {
  const others = memberIds.filter((id) => id !== recorderId);
  if (others.length !== 1) {
    throw new ApiError(400, 'SPLIT_NEEDS_TWO_MEMBERS', 'แบ่งรายจ่ายได้เมื่อบ้านมีสมาชิกสองคน');
  }
  return others[0];
}

function halves(totalSatang: number, recorderId: string, otherMemberId: string): ShareOfMember[] {
  if (totalSatang < 2) throw new ApiError(400, 'AMOUNT_TOO_SMALL_TO_SPLIT', 'ยอดเต็มน้อยเกินกว่าจะแบ่งสองคน');
  const oddSatang = totalSatang % 2;
  const halfSatang = (totalSatang - oddSatang) / 2;
  return [
    { memberId: recorderId, amountSatang: halfSatang + oddSatang },
    { memberId: otherMemberId, amountSatang: halfSatang },
  ];
}

function customShares(totalSatang: number, memberIds: string[], raw: unknown): ShareOfMember[] {
  const given = Array.isArray(raw) ? raw.map(asShareFields) : [];
  const coversEachMemberOnce =
    given.length === memberIds.length && memberIds.every((id) => given.some((share) => share.memberId === id));
  if (!coversEachMemberOnce) throw new ApiError(400, 'INVALID_SHARES', 'กรอกส่วนแบ่งของสมาชิกทั้งสองคน');

  const shares = given.map((share) => ({
    memberId: share.memberId as string,
    amountSatang: parseShareAmount(share.amount),
  }));
  const sharedSatang = shares.reduce((sum, share) => sum + share.amountSatang, 0);
  if (sharedSatang !== totalSatang) {
    throw new ApiError(400, 'SHARES_NOT_EQUAL_TOTAL', 'ส่วนแบ่งรวมกันต้องเท่ากับยอดเต็ม');
  }
  return shares;
}

function asShareFields(raw: unknown): { memberId?: unknown; amount?: unknown } {
  return raw !== null && typeof raw === 'object' ? raw : {};
}

function parseShareAmount(raw: unknown): number {
  try {
    return parseBahtAmount(raw);
  } catch (error) {
    if (error instanceof ApiError) {
      throw new ApiError(400, 'INVALID_SHARE_AMOUNT', 'ส่วนแบ่งของแต่ละคนต้องเป็นจำนวนเงินที่มากกว่าศูนย์');
    }
    throw error;
  }
}
