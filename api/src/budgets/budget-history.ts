import type { BudgetScope, Prisma, PrismaClient } from '@prisma/client';
import type { Cycle } from '../cycle';
import { storedDateOf, thaiDate } from '../thai-time';

type BudgetDb = Pick<PrismaClient, 'budget' | '$transaction' | '$executeRaw'>;

export interface BudgetOfCycle {
  categoryId: string;
  memberId: string | null;
  scope: BudgetScope;
  amountSatang: number;
  dailyAllowanceEnabled: boolean;
}

export async function budgetsOfCycle(db: BudgetDb, cycle: Cycle, where: Prisma.BudgetWhereInput = {}): Promise<BudgetOfCycle[]> {
  const newestFirst = await db.budget.findMany({
    where: { ...where, effectiveFrom: { lte: storedDateOf(cycle.end) } },
    orderBy: { effectiveFrom: 'desc' },
    select: { categoryId: true, memberId: true, scope: true, amountSatang: true, dailyAllowanceEnabled: true },
  });
  const latestByHolder = new Map<string, (typeof newestFirst)[number]>();
  for (const row of newestFirst) {
    const holder = `${row.categoryId}:${row.memberId ?? ''}`;
    if (!latestByHolder.has(holder)) latestByHolder.set(holder, row);
  }
  return [...latestByHolder.values()].flatMap(({ amountSatang, ...row }) => (amountSatang === null ? [] : [{ ...row, amountSatang }]));
}

export interface BudgetHolderAmount {
  memberId: string | null;
  amountSatang: number | null;
}

export interface BudgetChange {
  categoryId: string;
  dailyAllowanceEnabled: boolean;
  amounts: BudgetHolderAmount[];
  updatedById: string;
  updatedAt: Date;
}

function lockOrder(a: BudgetHolderAmount, b: BudgetHolderAmount): number {
  if (a.memberId === null || b.memberId === null) return a.memberId === b.memberId ? 0 : a.memberId === null ? 1 : -1;
  return a.memberId.localeCompare(b.memberId);
}

export async function recordBudgetChange(db: BudgetDb, change: BudgetChange): Promise<void> {
  const effectiveFrom = thaiDate(change.updatedAt);
  const inLockOrder = [...change.amounts].sort(lockOrder);
  await db.$transaction(
    inLockOrder.map(({ memberId, amountSatang }) => {
      const scope: BudgetScope = memberId === null ? 'HOUSEHOLD' : 'PERSONAL';
      return db.$executeRaw`
        INSERT INTO "Budget" ("id", "categoryId", "memberId", "scope", "effectiveFrom", "amountSatang", "dailyAllowanceEnabled", "updatedById", "updatedAt")
        VALUES (gen_random_uuid(), ${change.categoryId}::uuid, ${memberId}::uuid, ${scope}::"BudgetScope", ${effectiveFrom}::date, ${amountSatang}, ${change.dailyAllowanceEnabled}, ${change.updatedById}::uuid, ${change.updatedAt})
        ON CONFLICT ("categoryId", "memberId", "effectiveFrom")
        DO UPDATE SET "amountSatang" = EXCLUDED."amountSatang", "dailyAllowanceEnabled" = EXCLUDED."dailyAllowanceEnabled", "updatedById" = EXCLUDED."updatedById", "updatedAt" = EXCLUDED."updatedAt"`;
    }),
  );
}
