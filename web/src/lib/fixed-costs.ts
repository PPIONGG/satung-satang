import type { Category, CategoryChoice, RecurringEntry } from './api';
import { formatBaht } from './format';
import { satangToBahtText } from './money';
import { SPLIT_METHOD_LABELS, type SplitDraft } from './split-preview';

export function splitSummaryOf(recurringEntry: Pick<RecurringEntry, 'splitMethod' | 'shares'>): string {
  const [onlyShare] = recurringEntry.shares;
  if (recurringEntry.splitMethod === 'SOLO' && onlyShare) return `ของ${onlyShare.member.displayName}คนเดียว`;
  return SPLIT_METHOD_LABELS[recurringEntry.splitMethod];
}

export function missingRecurringEntryStep(draft: { amount: string; categoryId: string; title: string }): string | null {
  if (!draft.amount.trim()) return 'ใส่จำนวนเงินก่อน';
  if (!draft.categoryId) return 'เลือกหมวดก่อน';
  if (!draft.title.trim()) return 'ใส่ชื่อรายการประจำก่อน';
  return null;
}

export interface RecurringEntryDraft {
  amount: string;
  categoryId: string;
  title: string;
  split: SplitDraft;
}

export function recurringEntryDraftOf(recurringEntry: RecurringEntry): RecurringEntryDraft {
  return {
    amount: satangToBahtText(recurringEntry.totalSatang),
    categoryId: recurringEntry.category.id,
    title: recurringEntry.title,
    split: {
      splitMethod: recurringEntry.splitMethod,
      soloMemberId: recurringEntry.shares[0]?.member.id ?? recurringEntry.createdBy.id,
      customShares: Object.fromEntries(recurringEntry.shares.map((share) => [share.member.id, satangToBahtText(share.amountSatang)])),
    },
  };
}

export function categoryChoicesKeeping(categories: CategoryChoice[], kept: Category | undefined): CategoryChoice[] {
  if (!kept || categories.some((category) => category.id === kept.id)) return categories;
  return [...categories, { ...kept, requiresMealKind: false }];
}

export function recurringEntriesByStopped(recurringEntries: RecurringEntry[]): { inUse: RecurringEntry[]; stopped: RecurringEntry[] } {
  return {
    inUse: recurringEntries.filter((recurringEntry) => !recurringEntry.stopped),
    stopped: recurringEntries.filter((recurringEntry) => recurringEntry.stopped),
  };
}

export function isSameDraft(draft: RecurringEntryDraft, other: RecurringEntryDraft): boolean {
  const members = new Set([...Object.keys(draft.split.customShares), ...Object.keys(other.split.customShares)]);
  return (
    draft.amount === other.amount &&
    draft.categoryId === other.categoryId &&
    draft.title === other.title &&
    draft.split.splitMethod === other.split.splitMethod &&
    draft.split.soloMemberId === other.split.soloMemberId &&
    [...members].every((memberId) => draft.split.customShares[memberId] === other.split.customShares[memberId])
  );
}

export function recurringEntryLabelOf(recurringEntry: RecurringEntry): string {
  const shares = recurringEntry.shares.length > 1 ? recurringEntry.shares.map((share) => `${share.member.displayName} ${formatBaht(share.amountSatang)}`) : [];
  return [`แก้ไข ${recurringEntry.title} ${formatBaht(recurringEntry.totalSatang)}`, recurringEntry.category.name, splitSummaryOf(recurringEntry), ...shares].join(', ');
}
