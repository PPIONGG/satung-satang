import { EntryType, type Prisma, type PrismaClient } from '@prisma/client';
import { ApiError } from '../api-error';
import type { CurrentMember } from '../members/member';
import { parseBahtAmount } from '../money';
import { storedDateOf, thaiDate } from '../thai-time';
import { findCategory, parseEntryDate, parseMealKind, parseNote, parseTitle, refuseMealKind } from './entry-fields';
import { entryViewInclude, toEntryView } from './entry-view';
import { splitExpense } from './split-shares';

type EntryDb = Pick<PrismaClient, 'entry' | 'category' | 'member'>;
type EntryOwnership = Pick<Prisma.EntryUncheckedCreateInput, 'categoryId' | 'mealKind' | 'splitMethod' | 'ownerId' | 'shares'>;

const SPLIT_FIELDS = ['splitMethod', 'shares', 'soloMemberId'] as const;

export async function recordEntry(db: EntryDb, member: CurrentMember, body: Record<string, unknown>, now: Date) {
  const type = parseEntryType(body.type);
  const totalSatang = parseBahtAmount(body.amount);
  const title = parseTitle(body.title);
  const note = parseNote(body.note);
  const date = parseEntryDate(body.date, thaiDate(now));
  const ownership =
    type === 'EXPENSE'
      ? await sharedAmongMembers(db, member, totalSatang, body)
      : await ownedByRecorder(db, member, type, body);

  const entry = await db.entry.create({
    data: {
      type,
      date: storedDateOf(date),
      title,
      note,
      totalSatang,
      ...ownership,
      createdById: member.id,
      createdAt: now,
      updatedById: member.id,
      updatedAt: now,
    },
    include: entryViewInclude,
  });
  return toEntryView(entry);
}

function parseEntryType(raw: unknown): EntryType {
  if (raw === undefined) return 'EXPENSE';
  const type = Object.values(EntryType).find((known) => known === raw);
  if (type === undefined) throw new ApiError(400, 'INVALID_ENTRY_TYPE', 'ไม่รู้จักประเภทรายการนี้');
  return type;
}

async function sharedAmongMembers(
  db: EntryDb,
  member: CurrentMember,
  totalSatang: number,
  body: Record<string, unknown>,
): Promise<EntryOwnership> {
  const category = await findCategory(db, 'EXPENSE', body.categoryId);
  const mealKind = parseMealKind(body.mealKind, category);
  const { splitMethod, shares } = await splitExpense(db, member, totalSatang, body);
  return { categoryId: category.id, mealKind, splitMethod, shares: { create: shares } };
}

async function ownedByRecorder(
  db: EntryDb,
  member: CurrentMember,
  type: Exclude<EntryType, 'EXPENSE'>,
  body: Record<string, unknown>,
): Promise<EntryOwnership> {
  if (SPLIT_FIELDS.some((field) => body[field] !== undefined)) {
    throw new ApiError(400, 'SPLIT_NOT_ALLOWED', 'แบ่งได้เฉพาะรายจ่าย');
  }
  if (body.ownerId !== undefined) throw new ApiError(400, 'OWNER_NOT_ALLOWED', 'บันทึกได้เฉพาะรายการของตัวเอง');
  refuseMealKind(body.mealKind);
  if (type === 'INCOME') {
    const category = await findCategory(db, 'INCOME', body.categoryId);
    return { categoryId: category.id, ownerId: member.id };
  }
  if (body.categoryId !== undefined && body.categoryId !== null) {
    throw new ApiError(400, 'CATEGORY_NOT_ALLOWED', 'ให้ยืมและรับคืนไม่มีหมวด');
  }
  return { ownerId: member.id };
}
