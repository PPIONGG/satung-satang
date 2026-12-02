import type { Entry, EntryType } from './api';

const ENTRY_TYPE_LABELS: Record<EntryType, string> = {
  EXPENSE: 'รายจ่าย',
  INCOME: 'รายรับ',
  LOAN_OUT: 'ให้ยืม',
  LOAN_REPAYMENT: 'รับคืน',
};

export const ENTRY_TYPES = (Object.keys(ENTRY_TYPE_LABELS) as EntryType[]).map((value) => ({
  value,
  label: ENTRY_TYPE_LABELS[value],
}));

export function entryTypeLabel(type: EntryType): string {
  return ENTRY_TYPE_LABELS[type];
}

export function entryKindLabel(entry: Pick<Entry, 'type' | 'category'>): string {
  return [entryTypeLabel(entry.type), entry.category?.name].filter(Boolean).join(' · ');
}
