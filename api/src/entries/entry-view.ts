import { Prisma } from '@prisma/client';
import { calendarDateOf } from '../thai-time';

const memberSummary = { select: { id: true, displayName: true } } as const;

export const entryViewInclude = {
  category: { select: { id: true, name: true } },
  shares: { select: { member: memberSummary, amountSatang: true }, orderBy: { member: { username: 'asc' } } },
  owner: memberSummary,
  createdBy: memberSummary,
  updatedBy: memberSummary,
} satisfies Prisma.EntryInclude;

type EntryWithView = Prisma.EntryGetPayload<{ include: typeof entryViewInclude }>;

export function toEntryView(entry: EntryWithView) {
  return {
    id: entry.id,
    type: entry.type,
    date: calendarDateOf(entry.date),
    title: entry.title,
    note: entry.note,
    totalSatang: entry.totalSatang,
    category: entry.category,
    splitMethod: entry.splitMethod,
    mealKind: entry.mealKind,
    shares: entry.shares,
    owner: entry.owner,
    createdBy: entry.createdBy,
    createdAt: entry.createdAt.toISOString(),
    updatedBy: entry.updatedBy,
    updatedAt: entry.updatedAt.toISOString(),
  };
}
