import { type Prisma, type PrismaClient, RecurringEntryType, RecurringFrequency } from '@prisma/client';
import { ApiError } from '../api-error';
import { findCategory, parseTitle, UUID } from '../entries/entry-fields';
import { type ShareOfMember, splitExpense } from '../entries/split-shares';
import type { CurrentMember } from '../members/member';
import { parseBahtAmount } from '../money';

type RecurringEntryDb = Pick<PrismaClient, 'recurringEntry' | 'category' | 'member'>;
type TransactingDb = RecurringEntryDb & Pick<PrismaClient, '$transaction'>;

export const memberSummary = { select: { id: true, displayName: true } } as const;

export const recurringEntrySummary = {
  id: true,
  title: true,
  totalSatang: true,
  category: { select: { id: true, name: true } },
  splitMethod: true,
  frequency: true,
  dueDay: true,
  dueMonth: true,
} satisfies Prisma.RecurringEntrySelect;

export const recurringIncomeSummary = {
  id: true,
  title: true,
  totalSatang: true,
  category: { select: { id: true, name: true } },
  frequency: true,
  dueDay: true,
  dueMonth: true,
} satisfies Prisma.RecurringEntrySelect;

const storedRecurringEntry = {
  ...recurringEntrySummary,
  type: true,
  stopped: true,
  owner: memberSummary,
  shares: { select: { member: memberSummary, amountSatang: true }, orderBy: { member: { username: 'asc' } } },
} satisfies Prisma.RecurringEntrySelect;

type StoredRecurringEntry = Prisma.RecurringEntryGetPayload<{ select: typeof storedRecurringEntry }>;

function viewOf({ type, owner, splitMethod, shares, ...shown }: StoredRecurringEntry) {
  return type === 'INCOME' ? { ...shown, owner } : { ...shown, splitMethod, shares };
}

const FIELDS_OF_A_SPLIT = ['splitMethod', 'shares', 'soloMemberId'] as const;

interface RecurringEntryContext {
  recorderId: string;
  keptCategoryId: string | null;
}

interface TypeDependentColumns {
  categoryId: string;
  splitMethod: Prisma.RecurringEntryUncheckedCreateInput['splitMethod'];
  ownerId: string | null;
  shares: ShareOfMember[];
}

async function sharedAmongMembers(db: RecurringEntryDb, totalSatang: number, body: Record<string, unknown>, context: RecurringEntryContext): Promise<TypeDependentColumns> {
  if (body.ownerId !== undefined) throw new ApiError(400, 'OWNER_NOT_ALLOWED', 'รายการประจำแบบรายจ่ายไม่มีเจ้าของ ใช้วิธีแบ่งแทน');
  const category = await findCategory(db, 'EXPENSE', body.categoryId, context.keptCategoryId);
  const { splitMethod, shares } = await splitExpense(db, context.recorderId, totalSatang, body);
  return { categoryId: category.id, splitMethod, ownerId: null, shares };
}

async function ownedByOneMember(db: RecurringEntryDb, body: Record<string, unknown>, context: RecurringEntryContext): Promise<TypeDependentColumns> {
  if (FIELDS_OF_A_SPLIT.some((field) => body[field] !== undefined)) throw new ApiError(400, 'SPLIT_NOT_ALLOWED', 'รายรับประจำไม่มีวิธีแบ่ง');
  const category = await findCategory(db, 'INCOME', body.categoryId, context.keptCategoryId);
  if (body.ownerId === undefined || body.ownerId === null) throw new ApiError(400, 'OWNER_REQUIRED', 'เลือกเจ้าของของรายรับประจำ');
  const ownerId = String(body.ownerId);
  const owner = UUID.test(ownerId) ? await db.member.findUnique({ where: { id: ownerId }, select: { id: true } }) : null;
  if (!owner) throw new ApiError(400, 'MEMBER_NOT_FOUND', 'ไม่พบสมาชิกคนนี้');
  return { categoryId: category.id, splitMethod: null, ownerId: owner.id, shares: [] };
}

async function parseRecurringEntry(db: RecurringEntryDb, type: RecurringEntryType, body: Record<string, unknown>, context: RecurringEntryContext) {
  const totalSatang = parseBahtAmount(body.amount);
  const title = parseTitle(body.title);
  const { shares, ...byType } = type === 'INCOME' ? await ownedByOneMember(db, body, context) : await sharedAmongMembers(db, totalSatang, body, context);
  const frequency = parseFrequency(body.frequency);
  return { columns: { type, title, totalSatang, ...byType, frequency, ...parseDue(frequency, body) }, shares };
}

function parseType(raw: unknown, whenNotSent: RecurringEntryType): RecurringEntryType {
  if (raw === undefined) return whenNotSent;
  const type = Object.values(RecurringEntryType).find((known) => known === raw);
  if (type === undefined) throw new ApiError(400, 'INVALID_RECURRING_ENTRY_TYPE', 'เลือกประเภทเป็นรายจ่ายหรือรายรับ');
  return type;
}

const LAST_DAY_OF_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isWholeNumberWithin(raw: unknown, first: number, last: number): raw is number {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= first && raw <= last;
}

export interface Due {
  dueDay: number | null;
  dueMonth: number | null;
}

function parseDue(frequency: RecurringFrequency, body: Record<string, unknown>): Due {
  const dueDay = body.dueDay ?? null;
  const dueMonth = body.dueMonth ?? null;
  if (dueDay !== null && !isWholeNumberWithin(dueDay, 1, 31)) throw new ApiError(400, 'INVALID_DUE_DAY', 'วันครบกำหนดต้องเป็นวันที่ 1 ถึง 31');
  if (dueMonth === null) return { dueDay, dueMonth };
  if (frequency !== 'YEARLY') throw new ApiError(400, 'DUE_MONTH_NOT_ALLOWED', 'รายการประจำทุกรอบบัญชีไม่มีเดือนครบกำหนด');
  if (!isWholeNumberWithin(dueMonth, 1, 12)) throw new ApiError(400, 'INVALID_DUE_MONTH', 'เดือนครบกำหนดต้องเป็นเดือน 1 ถึง 12');
  if (dueDay === null) throw new ApiError(400, 'DUE_DAY_REQUIRED', 'ใส่วันครบกำหนดก่อนเลือกเดือน');
  if (dueDay > LAST_DAY_OF_MONTH[dueMonth - 1]) throw new ApiError(400, 'DUE_DAY_NOT_IN_MONTH', 'เดือนนี้ไม่มีวันที่นี้');
  return { dueDay, dueMonth };
}

function parseFrequency(raw: unknown): RecurringFrequency {
  if (raw === undefined) return 'EVERY_CYCLE';
  const frequency = Object.values(RecurringFrequency).find((known) => known === raw);
  if (frequency === undefined) throw new ApiError(400, 'INVALID_FREQUENCY', 'เลือกความถี่เป็นทุกรอบบัญชีหรือรายปี');
  return frequency;
}

export async function addRecurringEntry(db: RecurringEntryDb, member: CurrentMember, body: Record<string, unknown>, now: Date) {
  const type = parseType(body.type, 'EXPENSE');
  const { columns, shares } = await parseRecurringEntry(db, type, body, { recorderId: member.id, keptCategoryId: null });
  const added = await db.recurringEntry.create({
    data: { ...columns, shares: { create: shares }, createdById: member.id, createdAt: now, updatedById: member.id, updatedAt: now },
    select: storedRecurringEntry,
  });
  return viewOf(added);
}

export async function editRecurringEntry(db: TransactingDb, editor: CurrentMember, id: string, body: Record<string, unknown>, now: Date) {
  const existing = await existingRecurringEntry(db, id);
  const type = parseType(body.type, existing.type);
  if (type !== existing.type) throw new ApiError(400, 'TYPE_NOT_CHANGEABLE', 'เปลี่ยนประเภทของรายการประจำไม่ได้ ลบแล้วเพิ่มใหม่แทน');
  const { columns, shares } = await parseRecurringEntry(db, type, body, { recorderId: existing.createdById, keptCategoryId: existing.categoryId });
  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "RecurringEntry" WHERE id = ${existing.id}::uuid FOR UPDATE`;
    if (locked.length === 0) throw recurringEntryNotFound();
    const edited = await tx.recurringEntry.update({
      where: { id: existing.id },
      data: { ...columns, shares: { deleteMany: {}, create: shares }, updatedById: editor.id, updatedAt: now },
      select: storedRecurringEntry,
    });
    return viewOf(edited);
  });
}

export async function setRecurringEntryStopped(db: RecurringEntryDb, editor: CurrentMember, id: string, body: Record<string, unknown>, now: Date) {
  if (typeof body.stopped !== 'boolean') throw new ApiError(400, 'INVALID_STOPPED', 'เลือกว่าจะหยุดหรือใช้รายการประจำนี้ต่อ');
  const existing = await existingRecurringEntry(db, id);
  await db.recurringEntry.updateMany({ where: { id: existing.id }, data: { stopped: body.stopped, updatedById: editor.id, updatedAt: now } });
  const changed = await db.recurringEntry.findUnique({ where: { id: existing.id }, select: storedRecurringEntry });
  if (!changed) throw recurringEntryNotFound();
  return viewOf(changed);
}

export async function deleteRecurringEntry(db: RecurringEntryDb, id: string): Promise<void> {
  const existing = await existingRecurringEntry(db, id);
  const { count } = await db.recurringEntry.deleteMany({ where: { id: existing.id } });
  if (count === 0) throw recurringEntryNotFound();
}

function recurringEntryNotFound(): ApiError {
  return new ApiError(404, 'RECURRING_ENTRY_NOT_FOUND', 'ไม่พบรายการประจำนี้');
}

async function existingRecurringEntry(db: RecurringEntryDb, id: string) {
  const recurringEntry = UUID.test(id) ? await db.recurringEntry.findUnique({ where: { id }, select: { id: true, type: true, createdById: true, categoryId: true } }) : null;
  if (!recurringEntry) throw recurringEntryNotFound();
  return recurringEntry;
}
