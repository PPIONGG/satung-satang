import type { BudgetScope, Category, CategoryChoice, FixedCosts, FixedCostsBudget, FixedCostsOfMember, RecurringEntry, RecurringEntryType, RecurringFrequency, RecurringIncome } from './api';
import { formatBaht, formatMonthShort } from './format';
import { satangToBahtText } from './money';
import { SPLIT_METHOD_LABELS, type SplitDraft } from './split-preview';

export interface SplitOfRecurringEntry {
  splitMethod: RecurringEntry['splitMethod'];
  shares: { member: { displayName: string } }[];
}

export function splitSummaryOf(recurringEntry: SplitOfRecurringEntry): string {
  const [onlyShare] = recurringEntry.shares;
  if (recurringEntry.splitMethod === 'SOLO' && onlyShare) return `ของ${onlyShare.member.displayName}คนเดียว`;
  return SPLIT_METHOD_LABELS[recurringEntry.splitMethod];
}

export interface RecurringEntryDraft {
  amount: string;
  categoryId: string;
  title: string;
  frequency: RecurringFrequency;
  dueDay: string;
  dueMonth: number | null;
  split: SplitDraft;
}

type DraftWithoutSplit = Omit<RecurringEntryDraft, 'split'>;

const WHOLE_NUMBER = /^\d+$/;
const LAST_DAY_OF_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function dueMonthOf(draft: DraftWithoutSplit): number | null {
  return draft.frequency === 'YEARLY' ? draft.dueMonth : null;
}

function typedDueDayOf(draft: DraftWithoutSplit): string {
  return draft.dueDay.trim();
}

function missingDueStep(draft: DraftWithoutSplit): string | null {
  const dueDay = typedDueDayOf(draft);
  const dueMonth = dueMonthOf(draft);
  if (dueDay === '') return dueMonth === null ? null : 'ใส่วันครบกำหนดก่อนเลือกเดือน';
  if (!WHOLE_NUMBER.test(dueDay) || Number(dueDay) < 1 || Number(dueDay) > 31) return 'วันครบกำหนดต้องเป็นวันที่ 1 ถึง 31';
  if (dueMonth !== null && Number(dueDay) > LAST_DAY_OF_MONTH[dueMonth - 1]) return 'เดือนนี้ไม่มีวันที่นี้';
  return null;
}

export function missingRecurringEntryStep(draft: DraftWithoutSplit): string | null {
  if (!draft.amount.trim()) return 'ใส่จำนวนเงินก่อน';
  if (!draft.categoryId) return 'เลือกหมวดก่อน';
  if (!draft.title.trim()) return 'ใส่ชื่อรายการประจำก่อน';
  return missingDueStep(draft);
}

export function recurringEntryRequestOf(draft: DraftWithoutSplit) {
  const dueDay = typedDueDayOf(draft);
  return {
    title: draft.title,
    amount: draft.amount,
    categoryId: draft.categoryId,
    frequency: draft.frequency,
    dueDay: dueDay === '' ? null : Number(dueDay),
    dueMonth: dueMonthOf(draft),
  };
}

export function dueSummaryOf(due: Pick<RecurringEntry, 'dueDay' | 'dueMonth'>): string | null {
  if (due.dueDay === null) return null;
  return due.dueMonth === null ? `ครบกำหนดวันที่ ${due.dueDay}` : `ครบกำหนด ${due.dueDay} ${formatMonthShort(due.dueMonth)}`;
}

function yearAndDueNotesOf(recurring: Pick<RecurringEntry, 'frequency' | 'totalSatang' | 'dueDay' | 'dueMonth'>): string[] {
  const wholeYear = recurring.frequency === 'YEARLY' ? [`รายปี ${formatBaht(recurring.totalSatang)}`] : [];
  const due = dueSummaryOf(recurring);
  return [...wholeYear, ...(due === null ? [] : [due])];
}

export function recurringEntryNotesOf(recurringEntry: RecurringEntry): string[] {
  return [recurringEntry.category.name, splitSummaryOf(recurringEntry), ...yearAndDueNotesOf(recurringEntry)];
}

export function recurringIncomeNotesOf(recurringIncome: RecurringIncome): string[] {
  return [recurringIncome.category.name, `ของ${recurringIncome.owner.displayName}`, ...yearAndDueNotesOf(recurringIncome)];
}

export function recurringIncomeLabelOf(recurringIncome: RecurringIncome): string {
  return [`แก้ไข ${recurringIncome.title} ${formatBaht(recurringIncome.perCycleSatang)}`, ...recurringIncomeNotesOf(recurringIncome)].join(', ');
}

export interface RecurringIncomeDraft extends DraftWithoutSplit {
  ownerId: string;
}

export function recurringIncomeDraftOf(recurringIncome: RecurringIncome): RecurringIncomeDraft {
  return {
    amount: satangToBahtText(recurringIncome.totalSatang),
    categoryId: recurringIncome.category.id,
    title: recurringIncome.title,
    frequency: recurringIncome.frequency,
    dueDay: recurringIncome.dueDay === null ? '' : String(recurringIncome.dueDay),
    dueMonth: recurringIncome.dueMonth,
    ownerId: recurringIncome.owner.id,
  };
}

const INCOME: RecurringEntryType = 'INCOME';

export function recurringIncomeRequestOf(draft: RecurringIncomeDraft) {
  return { ...recurringEntryRequestOf(draft), type: INCOME, ownerId: draft.ownerId };
}

export function isSameIncomeDraft(draft: RecurringIncomeDraft, other: RecurringIncomeDraft): boolean {
  return isSameWithoutSplit(draft, other) && draft.ownerId === other.ownerId;
}

export interface PlannedLeftover {
  label: string;
  amount: string;
  over: boolean;
}

export function plannedLeftoverOf({ plannedLeftoverSatang }: Pick<FixedCostsOfMember, 'plannedLeftoverSatang'>): PlannedLeftover | null {
  if (plannedLeftoverSatang === null) return null;
  if (plannedLeftoverSatang < 0) return { label: 'ค่าใช้จ่ายคงที่เกินรายรับประจำ', amount: formatBaht(-plannedLeftoverSatang), over: true };
  return { label: 'เหลือตามแผน', amount: formatBaht(plannedLeftoverSatang), over: false };
}

export function recurringEntryDraftOf(recurringEntry: RecurringEntry): RecurringEntryDraft {
  return {
    amount: satangToBahtText(recurringEntry.totalSatang),
    categoryId: recurringEntry.category.id,
    title: recurringEntry.title,
    frequency: recurringEntry.frequency,
    dueDay: recurringEntry.dueDay === null ? '' : String(recurringEntry.dueDay),
    dueMonth: recurringEntry.dueMonth,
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

export function recurringEntriesByStopped<T extends { stopped: boolean }>(recurringEntries: T[]): { inUse: T[]; stopped: T[] } {
  return {
    inUse: recurringEntries.filter((recurringEntry) => !recurringEntry.stopped),
    stopped: recurringEntries.filter((recurringEntry) => recurringEntry.stopped),
  };
}

function isSameWithoutSplit(draft: DraftWithoutSplit, other: DraftWithoutSplit): boolean {
  return (
    draft.amount === other.amount &&
    draft.categoryId === other.categoryId &&
    draft.title === other.title &&
    draft.frequency === other.frequency &&
    typedDueDayOf(draft) === typedDueDayOf(other) &&
    dueMonthOf(draft) === dueMonthOf(other)
  );
}

export function isSameDraft(draft: RecurringEntryDraft, other: RecurringEntryDraft): boolean {
  const members = new Set([...Object.keys(draft.split.customShares), ...Object.keys(other.split.customShares)]);
  return (
    isSameWithoutSplit(draft, other) &&
    draft.split.splitMethod === other.split.splitMethod &&
    draft.split.soloMemberId === other.split.soloMemberId &&
    [...members].every((memberId) => draft.split.customShares[memberId] === other.split.customShares[memberId])
  );
}

export function recurringEntryLabelOf(recurringEntry: RecurringEntry): string {
  const shares = recurringEntry.shares.length > 1 ? recurringEntry.shares.map((share) => `${share.member.displayName} ${formatBaht(share.perCycleSatang)}`) : [];
  return [`แก้ไข ${recurringEntry.title} ${formatBaht(recurringEntry.perCycleSatang)}`, ...recurringEntryNotesOf(recurringEntry), ...shares].join(', ');
}

export const BUDGET_SCOPE_LABELS: Record<BudgetScope, string> = { PERSONAL: 'งบรายคน', HOUSEHOLD: 'งบรวมของบ้าน' };

export function recurringEntriesOverBudgetNotesOf(budget: Pick<FixedCostsBudget, 'recurringEntriesOverBudgetSatang' | 'members'>): string[] {
  const ofHousehold = budget.recurringEntriesOverBudgetSatang === null ? [] : [`รายการประจำรวมกันเกินงบ ${formatBaht(budget.recurringEntriesOverBudgetSatang)}`];
  const ofMembers = budget.members.flatMap(({ member, recurringEntriesOverBudgetSatang }) =>
    recurringEntriesOverBudgetSatang === null ? [] : [`รายการประจำของ${member.displayName}เกินงบ ${formatBaht(recurringEntriesOverBudgetSatang)}`],
  );
  return [...ofHousehold, ...ofMembers];
}

export function noRecurringEntriesNoteOf(plan: Pick<FixedCosts, 'budgets' | 'recurringEntries'>): string | null {
  if (plan.recurringEntries.length > 0) return null;
  if (plan.budgets.some((budget) => budget.recurringEntries.length > 0)) return 'รายการประจำทุกรายการอยู่ในหมวดที่มีงบ ดูได้ใต้งบของหมวดนั้น';
  return 'ยังไม่มีรายการประจำ เพิ่มรายจ่ายที่เกิดซ้ำทุกรอบบัญชี เช่น ค่าที่พักหรือค่าบริการรายเดือน เพื่อดูว่ารอบหนึ่งบ้านต้องจ่ายเท่าไร';
}
