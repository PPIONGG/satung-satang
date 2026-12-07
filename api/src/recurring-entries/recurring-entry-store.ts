import type { Prisma, PrismaClient } from '@prisma/client';
import { findCategory, parseTitle } from '../entries/entry-fields';
import { splitExpense } from '../entries/split-shares';
import type { CurrentMember } from '../members/member';
import { parseBahtAmount } from '../money';

type RecurringEntryDb = Pick<PrismaClient, 'recurringEntry' | 'category' | 'member'>;

const memberSummary = { select: { id: true, displayName: true } } as const;

export const recurringEntrySummary = {
  id: true,
  title: true,
  totalSatang: true,
  category: { select: { id: true, name: true } },
  splitMethod: true,
} satisfies Prisma.RecurringEntrySelect;

const recurringEntryView = {
  ...recurringEntrySummary,
  shares: { select: { member: memberSummary, amountSatang: true }, orderBy: { member: { username: 'asc' } } },
} satisfies Prisma.RecurringEntrySelect;

export async function addRecurringExpense(db: RecurringEntryDb, member: CurrentMember, body: Record<string, unknown>, now: Date) {
  const totalSatang = parseBahtAmount(body.amount);
  const title = parseTitle(body.title);
  const category = await findCategory(db, 'EXPENSE', body.categoryId, null);
  const { splitMethod, shares } = await splitExpense(db, member.id, totalSatang, body);
  return db.recurringEntry.create({
    data: {
      title,
      totalSatang,
      categoryId: category.id,
      splitMethod,
      shares: { create: shares },
      createdById: member.id,
      createdAt: now,
      updatedById: member.id,
      updatedAt: now,
    },
    select: recurringEntryView,
  });
}
