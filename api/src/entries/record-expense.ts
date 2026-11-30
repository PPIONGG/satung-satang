import type { PrismaClient } from '@prisma/client';
import type { CurrentMember } from '../members/member';
import { parseBahtAmount } from '../money';
import { storedDateOf, thaiDate } from '../thai-time';
import { findExpenseCategory, parseEntryDate, parseNote, parseTitle } from './entry-fields';
import { entryViewInclude, toEntryView } from './entry-view';

export async function recordSoloExpense(
  db: Pick<PrismaClient, 'entry' | 'category'>,
  member: CurrentMember,
  body: Record<string, unknown>,
  now: Date,
) {
  const totalSatang = parseBahtAmount(body.amount);
  const title = parseTitle(body.title);
  const note = parseNote(body.note);
  const date = parseEntryDate(body.date, thaiDate(now));
  const categoryId = await findExpenseCategory(db, body.categoryId);

  const entry = await db.entry.create({
    data: {
      type: 'EXPENSE',
      date: storedDateOf(date),
      title,
      note,
      totalSatang,
      categoryId,
      splitMethod: 'SOLO',
      shares: { create: [{ memberId: member.id, amountSatang: totalSatang }] },
      createdById: member.id,
      createdAt: now,
      updatedById: member.id,
      updatedAt: now,
    },
    include: entryViewInclude,
  });
  return toEntryView(entry);
}
