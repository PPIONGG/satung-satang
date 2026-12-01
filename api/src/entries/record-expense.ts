import type { PrismaClient } from '@prisma/client';
import type { CurrentMember } from '../members/member';
import { parseBahtAmount } from '../money';
import { storedDateOf, thaiDate } from '../thai-time';
import { findExpenseCategory, parseEntryDate, parseMealKind, parseNote, parseTitle } from './entry-fields';
import { entryViewInclude, toEntryView } from './entry-view';
import { splitExpense } from './split-shares';

export async function recordExpense(
  db: Pick<PrismaClient, 'entry' | 'category' | 'member'>,
  member: CurrentMember,
  body: Record<string, unknown>,
  now: Date,
) {
  const totalSatang = parseBahtAmount(body.amount);
  const title = parseTitle(body.title);
  const note = parseNote(body.note);
  const date = parseEntryDate(body.date, thaiDate(now));
  const category = await findExpenseCategory(db, body.categoryId);
  const mealKind = parseMealKind(body.mealKind, category);
  const { splitMethod, shares } = await splitExpense(db, member, totalSatang, body);

  const entry = await db.entry.create({
    data: {
      type: 'EXPENSE',
      date: storedDateOf(date),
      title,
      note,
      totalSatang,
      categoryId: category.id,
      splitMethod,
      mealKind,
      shares: { create: shares },
      createdById: member.id,
      createdAt: now,
      updatedById: member.id,
      updatedAt: now,
    },
    include: entryViewInclude,
  });
  return toEntryView(entry);
}
