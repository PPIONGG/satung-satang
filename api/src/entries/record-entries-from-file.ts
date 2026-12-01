import type { PrismaClient } from '@prisma/client';
import { toCurrentMember } from '../members/member';
import { recordEntry } from './entry-store';

export interface PlannedEntry {
  by: string;
  type?: string;
  date: string;
  title: string;
  amount: string;
  category?: string;
  mealKind?: string;
  note?: string;
  split?: 'HALF' | Record<string, string>;
}

type RecordedEntry = Awaited<ReturnType<typeof recordEntry>>;
type TransactionDb = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

class DryRunFinished extends Error {
  constructor(readonly recorded: RecordedEntry[]) {
    super('dry run');
  }
}

export async function recordPlannedEntries(
  db: PrismaClient,
  planned: PlannedEntry[],
  options: { apply: boolean; now: Date },
): Promise<RecordedEntry[]> {
  try {
    return await db.$transaction(
      async (tx) => {
        const recorded: RecordedEntry[] = [];
        for (const [index, row] of planned.entries()) {
          recorded.push(await recordRow(tx, row, index + 1, options.now));
        }
        if (!options.apply) throw new DryRunFinished(recorded);
        return recorded;
      },
      { timeout: 60_000 },
    );
  } catch (error) {
    if (error instanceof DryRunFinished) return error.recorded;
    throw error;
  }
}

async function recordRow(tx: TransactionDb, row: PlannedEntry, rowNumber: number, now: Date): Promise<RecordedEntry> {
  try {
    const member = await memberNamed(tx, row.by);
    return await recordEntry(tx, toCurrentMember(member), await apiBodyOf(tx, row, member.id), now);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`แถวที่ ${rowNumber} (${row.title}): ${reason}`);
  }
}

async function memberNamed(tx: TransactionDb, username: string) {
  const member = await tx.member.findUnique({ where: { username } });
  if (!member) throw new Error(`ไม่พบสมาชิก ${username}`);
  return member;
}

async function apiBodyOf(tx: TransactionDb, row: PlannedEntry, recorderId: string): Promise<Record<string, unknown>> {
  const type = row.type ?? 'EXPENSE';
  const body: Record<string, unknown> = { type, date: row.date, title: row.title, amount: row.amount, note: row.note };
  if (row.category !== undefined) body.categoryId = await categoryIdNamed(tx, type, row.category);
  if (row.mealKind !== undefined) body.mealKind = row.mealKind;
  if (type !== 'EXPENSE') return body;
  if (row.split === undefined) return { ...body, splitMethod: 'SOLO', soloMemberId: recorderId };
  if (row.split === 'HALF') return { ...body, splitMethod: 'HALF' };
  const shares = [];
  for (const [username, amount] of Object.entries(row.split)) {
    shares.push({ memberId: (await memberNamed(tx, username)).id, amount });
  }
  return { ...body, splitMethod: 'CUSTOM', shares };
}

async function categoryIdNamed(tx: TransactionDb, type: string, name: string): Promise<string> {
  const kind = type === 'INCOME' ? 'INCOME' : 'EXPENSE';
  const category = await tx.category.findFirst({ where: { kind, name } });
  if (!category) throw new Error(`ไม่พบหมวด ${name}`);
  return category.id;
}
