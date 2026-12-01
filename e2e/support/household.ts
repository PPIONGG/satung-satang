import { PrismaClient } from '@prisma/client';
import { FOOD_AND_DRINKS_KEY } from '../../api/src/categories/default-categories';
import { seedDefaultCategories } from '../../api/src/categories/seed-default-categories';
import { createMember } from '../../api/src/members/create-member';
import { assertBrowserTestDatabase, E2E_DATABASE_URL } from './e2e-env';

export const MEMBER_1 = { username: 'member1', displayName: 'สมาชิก 1', password: 'fictional-pass-1234' };
export const MEMBER_2 = { username: 'member2', displayName: 'สมาชิก 2', password: 'fictional-pass-5678' };

function connect(): PrismaClient {
  assertBrowserTestDatabase(E2E_DATABASE_URL);
  return new PrismaClient({ datasourceUrl: E2E_DATABASE_URL });
}

export async function freshHousehold() {
  const db = connect();
  try {
    const rows = await db.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
    await db.$executeRawUnsafe(`TRUNCATE ${rows.map((row) => `"${row.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
    await seedDefaultCategories(db);
    const member1 = await createMember(db, MEMBER_1);
    const member2 = await createMember(db, MEMBER_2);
    const food = await db.category.findUniqueOrThrow({ where: { key: FOOD_AND_DRINKS_KEY } });
    return { member1, member2, foodCategoryId: food.id };
  } finally {
    await db.$disconnect();
  }
}

export async function expireAllSessions(): Promise<void> {
  const db = connect();
  try {
    await db.session.updateMany({ data: { expiresAt: new Date('2000-01-01T00:00:00.000Z') } });
  } finally {
    await db.$disconnect();
  }
}
