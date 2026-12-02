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

export interface PersonalBudgetChange {
  categoryId: string;
  dailyAllowanceEnabled: boolean;
  amounts: { memberId: string; amountSatang: number | null }[];
  updatedById: string;
  updatedAt: Date;
}

export async function recordPersonalBudgetChange(db: BudgetDb, change: PersonalBudgetChange): Promise<void> {
  const effectiveFrom = thaiDate(change.updatedAt);
  const inLockOrder = [...change.amounts].sort((a, b) => a.memberId.localeCompare(b.memberId));
  await db.$transaction(
    inLockOrder.map(
      ({ memberId, amountSatang }) => db.$executeRaw`
        INSERT INTO "Budget" ("id", "categoryId", "memberId", "scope", "effectiveFrom", "amountSatang", "dailyAllowanceEnabled", "updatedById", "updatedAt")
        VALUES (gen_random_uuid(), ${change.categoryId}::uuid, ${memberId}::uuid, 'PERSONAL', ${effectiveFrom}::date, ${amountSatang}, ${change.dailyAllowanceEnabled}, ${change.updatedById}::uuid, ${change.updatedAt})
        ON CONFLICT ("categoryId", "memberId", "effectiveFrom")
        DO UPDATE SET "amountSatang" = EXCLUDED."amountSatang", "updatedById" = EXCLUDED."updatedById", "updatedAt" = EXCLUDED."updatedAt"`,
    ),
  );
}
