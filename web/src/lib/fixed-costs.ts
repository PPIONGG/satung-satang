import type { RecurringEntry } from './api';
import { SPLIT_METHOD_LABELS } from './split-preview';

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
