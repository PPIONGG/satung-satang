import type { EntryType, PrismaClient } from '@prisma/client';
import { type Cycle, datesOf } from '../cycle';
import { householdMembersSeenBy } from '../members/household-members';
import { divideRoundingHalfAwayFromZero } from '../money';
import { datesWithin } from '../requested-cycle';
import { calendarDateOf } from '../thai-time';

type SummaryDb = Pick<PrismaClient, 'entry' | 'entryShare' | 'member' | 'category'>;

const BASIS_POINTS_OF_WHOLE = 10_000;
const LARGEST_EXPENSES_SHOWN = 5;

export interface TotalsByType {
  totalOf(type: EntryType): number;
  countOf(type: EntryType): number;
  entryCount: number;
}

export function basisPointsOf(part: number, whole: number): number | null {
  return whole === 0 ? null : divideRoundingHalfAwayFromZero(part * BASIS_POINTS_OF_WHOLE, whole);
}

export async function totalsByType(db: SummaryDb, cycle: Cycle): Promise<TotalsByType> {
  const totals = await db.entry.groupBy({
    by: ['type'],
    where: { date: datesWithin(cycle) },
    _sum: { totalSatang: true },
    _count: true,
  });
  return {
    totalOf: (type) => totals.find((total) => total.type === type)?._sum.totalSatang ?? 0,
    countOf: (type) => totals.find((total) => total.type === type)?._count ?? 0,
    entryCount: totals.reduce((count, total) => count + total._count, 0),
  };
}

function changeSince(previousSatang: number, currentSatang: number) {
  const changeSatang = currentSatang - previousSatang;
  return { previousSatang, changeSatang, changeBasisPoints: basisPointsOf(changeSatang, previousSatang) };
}

export function comparedWithPrevious(current: TotalsByType, previous: TotalsByType) {
  const previousIncomeSatang = previous.totalOf('INCOME');
  const previousExpenseSatang = previous.totalOf('EXPENSE');
  if (previousIncomeSatang === 0 && previousExpenseSatang === 0) return null;
  return {
    income: changeSince(previousIncomeSatang, current.totalOf('INCOME')),
    expense: changeSince(previousExpenseSatang, current.totalOf('EXPENSE')),
  };
}

export async function expenseByMember(db: SummaryDb, viewerId: string, cycle: Cycle, expenseSatang: number) {
  const [members, shares] = await Promise.all([
    householdMembersSeenBy(db, viewerId),
    db.entryShare.groupBy({
      by: ['memberId'],
      where: { entry: { type: 'EXPENSE', date: datesWithin(cycle) } },
      _sum: { amountSatang: true },
    }),
  ]);
  return members.map((member) => {
    const spentSatang = shares.find((share) => share.memberId === member.id)?._sum.amountSatang ?? 0;
    return {
      member,
      expenseSatang: spentSatang,
      partOfExpensesBasisPoints: basisPointsOf(spentSatang, expenseSatang),
    };
  });
}

export async function expenseByCategory(db: SummaryDb, cycle: Cycle, expenseSatang: number) {
  const totals = await db.entry.groupBy({
    by: ['categoryId'],
    where: { type: 'EXPENSE', date: datesWithin(cycle) },
    _sum: { totalSatang: true },
  });
  const categories = await db.category.findMany({
    where: { id: { in: totals.flatMap((total) => (total.categoryId ? [total.categoryId] : [])) } },
    select: { id: true, name: true },
  });
  return categories
    .map((category) => {
      const categorySatang = totals.find((total) => total.categoryId === category.id)?._sum.totalSatang ?? 0;
      return {
        category,
        expenseSatang: categorySatang,
        partOfExpensesBasisPoints: basisPointsOf(categorySatang, expenseSatang),
      };
    })
    .sort((a, b) => b.expenseSatang - a.expenseSatang || a.category.name.localeCompare(b.category.name, 'th'));
}

export async function largestExpenses(db: SummaryDb, cycle: Cycle) {
  const entries = await db.entry.findMany({
    where: { type: 'EXPENSE', date: datesWithin(cycle) },
    orderBy: [{ totalSatang: 'desc' }, { date: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
    take: LARGEST_EXPENSES_SHOWN,
    select: { id: true, title: true, date: true, totalSatang: true, category: { select: { id: true, name: true } } },
  });
  return entries.map((entry) => ({ ...entry, date: calendarDateOf(entry.date) }));
}

export async function dailyExpenses(db: SummaryDb, cycle: Cycle, today: string, averageSatang: number | null) {
  const totals = await db.entry.groupBy({
    by: ['date'],
    where: { type: 'EXPENSE', date: datesWithin(cycle) },
    _sum: { totalSatang: true },
  });
  const spentOn = new Map(totals.map((total) => [calendarDateOf(total.date), total._sum.totalSatang ?? 0]));
  return datesOf(cycle).map((date) => {
    if (date > today) return { date, expenseSatang: null, overAverageSatang: null };
    const expenseSatang = spentOn.get(date) ?? 0;
    return { date, expenseSatang, overAverageSatang: Math.max(expenseSatang - (averageSatang ?? 0), 0) };
  });
}
