import { execSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FOOD_AND_DRINKS_KEY } from '../src/categories/default-categories';
import { seedDefaultCategories } from '../src/categories/seed-default-categories';
import { createMember } from '../src/members/create-member';
import { MEMBER } from './fixtures';
import { client, startTestApp, TestClock, type TestApp } from './harness';
import { TEST_ENV } from './test-env';

const BUDGET_HISTORY_MIGRATION = '20261202090039_keep_budget_history';
const API_DIR = path.resolve(__dirname, '..');
const SCRATCH_DATABASE = `satung_test_budget_history_${process.pid}`;

const scratchUrl = new URL(TEST_ENV.DATABASE_URL);
scratchUrl.pathname = `/${SCRATCH_DATABASE}`;
const testDb = new PrismaClient({ datasourceUrl: TEST_ENV.DATABASE_URL });
const scratchDb = new PrismaClient({ datasourceUrl: scratchUrl.href });
const migrationsBefore = mkdtempSync(path.join(tmpdir(), 'satung-migrations-'));
let t: TestApp;

function migrate(schema: string) {
  execSync(`npx prisma migrate deploy --schema "${schema}"`, {
    cwd: API_DIR,
    env: { ...process.env, DATABASE_URL: scratchUrl.href },
    stdio: 'pipe',
  });
}

async function budgetBeforeHistory() {
  cpSync(path.join(API_DIR, 'prisma'), migrationsBefore, {
    recursive: true,
    filter: (source) => !source.includes(BUDGET_HISTORY_MIGRATION),
  });
  migrate(path.join(migrationsBefore, 'schema.prisma'));
  const member = await createMember(scratchDb, MEMBER);
  await seedDefaultCategories(scratchDb);
  const food = await scratchDb.category.findUniqueOrThrow({ where: { key: FOOD_AND_DRINKS_KEY } });
  await scratchDb.$executeRaw`
    INSERT INTO "Budget" ("id", "categoryId", "scope", "memberId", "amountSatang", "dailyAllowanceEnabled", "updatedById", "updatedAt")
    VALUES (gen_random_uuid(), ${food.id}::uuid, 'PERSONAL', ${member.id}::uuid, 310000, true, ${member.id}::uuid, now())`;
}

beforeAll(async () => {
  await testDb.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${SCRATCH_DATABASE}" WITH (FORCE)`);
  await testDb.$executeRawUnsafe(`CREATE DATABASE "${SCRATCH_DATABASE}"`);
  await budgetBeforeHistory();
  migrate(path.join(API_DIR, 'prisma', 'schema.prisma'));
  t = await startTestApp({ clock: new TestClock(new Date('2026-12-02T05:00:00.000Z')), env: { DATABASE_URL: scratchUrl.href } });
});

afterAll(async () => {
  await t?.close();
  await scratchDb.$disconnect();
  await testDb.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${SCRATCH_DATABASE}" WITH (FORCE)`);
  await testDb.$disconnect();
  rmSync(migrationsBefore, { recursive: true, force: true });
});

describe('งบที่ตั้งไว้ก่อนเก็บประวัติ', () => {
  it.each(['2020-01-15', '2026-11-01', '2026-12-02', '2027-06-15'])(
    'keeps the budget for the cycle holding %s, as before the history was kept',
    async (dateInCycle) => {
      const api = client(t.baseUrl);
      await api.post('/auth/login', { username: MEMBER.username, password: MEMBER.password });

      const reply = await api.get(`/food-budget?cycle=${dateInCycle}`);

      expect(reply.status).toBe(200);
      expect(reply.body.members[0]).toMatchObject({ member: { displayName: MEMBER.displayName }, budgetSatang: 310000 });
    },
  );
});
