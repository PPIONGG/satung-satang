import type { Prisma, PrismaClient } from '@prisma/client';
import { ApiError } from '../api-error';
import { findCategory, parseTitle, UUID } from '../entries/entry-fields';
import { splitExpense } from '../entries/split-shares';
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
} satisfies Prisma.RecurringEntrySelect;

const recurringEntryView = {
  ...recurringEntrySummary,
  stopped: true,
  shares: { select: { member: memberSummary, amountSatang: true }, orderBy: { member: { username: 'asc' } } },
} satisfies Prisma.RecurringEntrySelect;

interface RecurringExpenseContext {
  recorderId: string;
  keptCategoryId: string | null;
}

async function parseRecurringExpense(db: RecurringEntryDb, body: Record<string, unknown>, context: RecurringExpenseContext) {
  const totalSatang = parseBahtAmount(body.amount);
  const title = parseTitle(body.title);
  const category = await findCategory(db, 'EXPENSE', body.categoryId, context.keptCategoryId);
  const { splitMethod, shares } = await splitExpense(db, context.recorderId, totalSatang, body);
  return { columns: { title, totalSatang, categoryId: category.id, splitMethod }, shares };
}

export async function addRecurringExpense(db: RecurringEntryDb, member: CurrentMember, body: Record<string, unknown>, now: Date) {
  const { columns, shares } = await parseRecurringExpense(db, body, { recorderId: member.id, keptCategoryId: null });
  return db.recurringEntry.create({
    data: { ...columns, shares: { create: shares }, createdById: member.id, createdAt: now, updatedById: member.id, updatedAt: now },
    select: recurringEntryView,
  });
}

export async function editRecurringExpense(db: TransactingDb, editor: CurrentMember, id: string, body: Record<string, unknown>, now: Date) {
  const existing = await existingRecurringEntry(db, id);
  const { columns, shares } = await parseRecurringExpense(db, body, { recorderId: existing.createdById, keptCategoryId: existing.categoryId });
  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "RecurringEntry" WHERE id = ${existing.id}::uuid FOR UPDATE`;
    if (locked.length === 0) throw recurringEntryNotFound();
    return tx.recurringEntry.update({
      where: { id: existing.id },
      data: { ...columns, shares: { deleteMany: {}, create: shares }, updatedById: editor.id, updatedAt: now },
      select: recurringEntryView,
    });
  });
}

export async function setRecurringEntryStopped(db: RecurringEntryDb, editor: CurrentMember, id: string, body: Record<string, unknown>, now: Date) {
  if (typeof body.stopped !== 'boolean') throw new ApiError(400, 'INVALID_STOPPED', 'เลือกว่าจะหยุดหรือใช้รายการประจำนี้ต่อ');
  const existing = await existingRecurringEntry(db, id);
  await db.recurringEntry.updateMany({ where: { id: existing.id }, data: { stopped: body.stopped, updatedById: editor.id, updatedAt: now } });
  const changed = await db.recurringEntry.findUnique({ where: { id: existing.id }, select: recurringEntryView });
  if (!changed) throw recurringEntryNotFound();
  return changed;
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
  const recurringEntry = UUID.test(id) ? await db.recurringEntry.findUnique({ where: { id }, select: { id: true, createdById: true, categoryId: true } }) : null;
  if (!recurringEntry) throw recurringEntryNotFound();
  return recurringEntry;
}
