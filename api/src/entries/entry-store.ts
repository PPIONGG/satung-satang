import { EntryType, type MealKind, type PrismaClient, type SplitMethod } from '@prisma/client';
import { ApiError } from '../api-error';
import type { CurrentMember } from '../members/member';
import { parseBahtAmount } from '../money';
import { storedDateOf, thaiDate } from '../thai-time';
import {
  findCategory,
  parseEntryDate,
  parseMealKind,
  parseNote,
  parseTitle,
  refuseMealKind,
  UUID,
} from './entry-fields';
import { entryViewInclude, toEntryView } from './entry-view';
import { type ShareOfMember, splitExpense } from './split-shares';

type EntryDb = Pick<PrismaClient, 'entry' | 'category' | 'member'>;
type TransactingDb = EntryDb & Pick<PrismaClient, '$transaction'>;

interface EntryContext {
  recorderId: string;
  ownerId: string;
  keptCategoryId: string | null;
}

interface TypeDependentFields {
  categoryId: string | null;
  mealKind: MealKind | null;
  splitMethod: SplitMethod | null;
  ownerId: string | null;
  shares: ShareOfMember[];
}

const SPLIT_FIELDS = ['splitMethod', 'shares', 'soloMemberId'] as const;

export async function recordEntry(db: EntryDb, member: CurrentMember, body: Record<string, unknown>, now: Date) {
  const fields = await parseEntryFields(db, body, now, {
    recorderId: member.id,
    ownerId: member.id,
    keptCategoryId: null,
  });
  const entry = await db.entry.create({
    data: {
      ...fields.columns,
      shares: { create: fields.shares },
      createdById: member.id,
      createdAt: now,
      updatedById: member.id,
      updatedAt: now,
    },
    include: entryViewInclude,
  });
  return toEntryView(entry);
}

export async function findEntry(db: EntryDb, id: string) {
  return toEntryView(await existingEntry(db, id));
}

export async function editEntry(
  db: TransactingDb,
  editor: CurrentMember,
  id: string,
  body: Record<string, unknown>,
  now: Date,
) {
  const existing = await existingEntry(db, id);
  const fields = await parseEntryFields(db, body, now, {
    recorderId: existing.createdBy.id,
    ownerId: existing.owner?.id ?? existing.createdBy.id,
    keptCategoryId: existing.category?.id ?? null,
  });
  const entry = await db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Entry" WHERE id = ${existing.id}::uuid FOR UPDATE`;
    if (locked.length === 0) throw entryNotFound();
    return tx.entry.update({
      where: { id: existing.id },
      data: {
        ...fields.columns,
        shares: { deleteMany: {}, create: fields.shares },
        updatedById: editor.id,
        updatedAt: now,
      },
      include: entryViewInclude,
    });
  });
  return toEntryView(entry);
}

export async function deleteEntry(db: EntryDb, id: string): Promise<void> {
  const existing = await existingEntry(db, id);
  const { count } = await db.entry.deleteMany({ where: { id: existing.id } });
  if (count === 0) throw entryNotFound();
}

function entryNotFound(): ApiError {
  return new ApiError(404, 'ENTRY_NOT_FOUND', 'ไม่พบรายการนี้');
}

async function existingEntry(db: EntryDb, id: string) {
  const entry = UUID.test(id) ? await db.entry.findUnique({ where: { id }, include: entryViewInclude }) : null;
  if (!entry) throw entryNotFound();
  return entry;
}

async function parseEntryFields(db: EntryDb, body: Record<string, unknown>, now: Date, context: EntryContext) {
  const type = parseEntryType(body.type);
  const totalSatang = parseBahtAmount(body.amount);
  const title = parseTitle(body.title);
  const note = parseNote(body.note);
  const date = parseEntryDate(body.date, thaiDate(now));
  const { shares, ...typeDependent } =
    type === 'EXPENSE'
      ? await sharedAmongMembers(db, totalSatang, body, context)
      : await ownedByOneMember(db, type, body, context);
  return { columns: { type, date: storedDateOf(date), title, note, totalSatang, ...typeDependent }, shares };
}

function parseEntryType(raw: unknown): EntryType {
  if (raw === undefined) return 'EXPENSE';
  const type = Object.values(EntryType).find((known) => known === raw);
  if (type === undefined) throw new ApiError(400, 'INVALID_ENTRY_TYPE', 'ไม่รู้จักประเภทรายการนี้');
  return type;
}

async function sharedAmongMembers(
  db: EntryDb,
  totalSatang: number,
  body: Record<string, unknown>,
  context: EntryContext,
): Promise<TypeDependentFields> {
  const category = await findCategory(db, 'EXPENSE', body.categoryId, context.keptCategoryId);
  const mealKind = parseMealKind(body.mealKind, category);
  const { splitMethod, shares } = await splitExpense(db, context.recorderId, totalSatang, body);
  return { categoryId: category.id, mealKind, splitMethod, ownerId: null, shares };
}

async function ownedByOneMember(
  db: EntryDb,
  type: Exclude<EntryType, 'EXPENSE'>,
  body: Record<string, unknown>,
  context: EntryContext,
): Promise<TypeDependentFields> {
  if (SPLIT_FIELDS.some((field) => body[field] !== undefined)) {
    throw new ApiError(400, 'SPLIT_NOT_ALLOWED', 'แบ่งได้เฉพาะรายจ่าย');
  }
  if (body.ownerId !== undefined) throw new ApiError(400, 'OWNER_NOT_ALLOWED', 'บันทึกได้เฉพาะรายการของตัวเอง');
  refuseMealKind(body.mealKind);
  const owned = { mealKind: null, splitMethod: null, ownerId: context.ownerId, shares: [] };
  if (type === 'INCOME') {
    const category = await findCategory(db, 'INCOME', body.categoryId, context.keptCategoryId);
    return { ...owned, categoryId: category.id };
  }
  if (body.categoryId !== undefined && body.categoryId !== null) {
    throw new ApiError(400, 'CATEGORY_NOT_ALLOWED', 'ให้ยืมและรับคืนไม่มีหมวด');
  }
  return { ...owned, categoryId: null };
}
