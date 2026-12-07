import type { HouseholdMember, SplitMethod } from './api';
import { bahtTextToSatang } from './money';

export const SPLIT_METHOD_LABELS: Record<SplitMethod, string> = {
  SOLO: 'คนเดียว',
  HALF: 'หารครึ่ง',
  CUSTOM: 'กำหนดเอง',
};

export interface SplitDraft {
  splitMethod: SplitMethod;
  soloMemberId: string;
  customShares: Record<string, string>;
}

export interface SharePreview {
  member: HouseholdMember;
  satang: number | null;
}

export function previewShares(
  split: SplitDraft,
  amount: string,
  members: HouseholdMember[],
  recorderId: string,
): SharePreview[] {
  const totalSatang = bahtTextToSatang(amount);
  if (split.splitMethod === 'SOLO') {
    return members.filter((member) => member.id === split.soloMemberId).map((member) => ({ member, satang: totalSatang }));
  }
  if (split.splitMethod === 'CUSTOM') {
    return members.map((member) => ({ member, satang: bahtTextToSatang(split.customShares[member.id] ?? '') }));
  }
  const oddSatang = totalSatang === null ? 0 : totalSatang % 2;
  const halfSatang = totalSatang === null ? null : (totalSatang - oddSatang) / 2;
  return members.map((member) => ({
    member,
    satang: halfSatang === null ? null : member.id === recorderId ? halfSatang + oddSatang : halfSatang,
  }));
}

export function customSharesGap(shares: SharePreview[], amount: string): number | null {
  const totalSatang = bahtTextToSatang(amount);
  if (totalSatang === null || shares.some((share) => share.satang === null)) return null;
  return totalSatang - shares.reduce((sum, share) => sum + (share.satang ?? 0), 0);
}

export function missingSplitStep(split: SplitDraft, shares: SharePreview[], amount: string): string | null {
  if (split.splitMethod === 'CUSTOM') {
    if (shares.some((share) => !split.customShares[share.member.id]?.trim())) return 'ใส่ส่วนแบ่งของแต่ละคนก่อน';
    if (shares.some((share) => !share.satang)) return 'ส่วนแบ่งของแต่ละคนต้องเป็นจำนวนเงินที่มากกว่าศูนย์';
    if (customSharesGap(shares, amount) !== 0) return 'ส่วนแบ่งรวมกันต้องเท่ากับยอดเต็ม';
  }
  if (split.splitMethod === 'HALF' && shares.some((share) => share.satang === 0)) {
    return 'ยอดเต็มน้อยเกินกว่าจะแบ่งสองคน';
  }
  return null;
}

export function splitRequestOf(split: SplitDraft, shares: SharePreview[]) {
  if (split.splitMethod === 'SOLO') return { splitMethod: split.splitMethod, soloMemberId: split.soloMemberId };
  if (split.splitMethod === 'HALF') return { splitMethod: split.splitMethod };
  return {
    splitMethod: split.splitMethod,
    shares: shares.map((share) => ({ memberId: share.member.id, amount: split.customShares[share.member.id] })),
  };
}
