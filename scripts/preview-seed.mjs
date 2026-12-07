import { readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const BAHT = 100;
const FOOD_AND_DRINKS_KEY = 'food-and-drinks';
const BUDGETS_SINCE = '2020-01-01';
const FOOD_BUDGET_BAHT = { member1: '7000', member2: '3000' };
const KEPT_TABLES = ['Member', 'Category', 'HouseholdSettings', '_prisma_migrations'];

const PAST_DAY_PATTERN = [
  [{ by: 'member1', amount: '95.50', split: 'SOLO', mealKind: 'MAIN_MEAL' }],
  [{ by: 'member1', amount: '240', split: 'HALF', mealKind: 'MAIN_MEAL' }],
  [],
  [{ by: 'member1', amount: '1360', split: 'SOLO', mealKind: 'MAIN_MEAL' }],
  [
    { by: 'member2', amount: '105.25', split: 'SOLO', mealKind: 'SNACK_AND_DRINK' },
    { by: 'member1', amount: '180', split: 'HALF', mealKind: 'MAIN_MEAL' },
  ],
  [{ by: 'member2', amount: '420', split: 'SOLO', mealKind: 'MAIN_MEAL' }],
  [{ by: 'member1', amount: '250', split: 'SOLO', mealKind: 'SNACK_AND_DRINK' }],
];

const TODAY = [
  { by: 'member1', amount: '90', split: 'SOLO', mealKind: 'SNACK_AND_DRINK' },
  { by: 'member2', amount: '250', split: 'SOLO', mealKind: 'MAIN_MEAL' },
];

export function mealsOf(dates, today) {
  const past = dates.filter((date) => date < today);
  const pastMeals = past.flatMap((date, index) => PAST_DAY_PATTERN[index % PAST_DAY_PATTERN.length].map((meal) => ({ ...meal, date })));
  const todayMeals = dates.includes(today) ? TODAY.map((meal) => ({ ...meal, date: today })) : [];
  return [...pastMeals, ...todayMeals];
}

export function dayBefore(date) {
  const day = new Date(`${date}T00:00:00.000Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

export function previewTarget(launch) {
  const api = launch.configurations.find((configuration) => configuration.name === 'preview-api');
  const databaseUrl = api.env.DATABASE_URL;
  const name = new URL(databaseUrl).pathname.slice(1);
  if (!name.endsWith('_preview')) throw new Error(`ไม่เตรียมข้อมูลลง "${name}": คำสั่งนี้ล้างข้อมูล จึงใช้ได้กับฐานที่ชื่อลงท้าย _preview เท่านั้น`);
  return { databaseUrl, apiUrl: `http://localhost:${api.env.PORT}` };
}

async function sessionOf(apiUrl, account) {
  const reply = await fetch(`${apiUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: account.username, password: account.password }),
  });
  if (!reply.ok) throw new Error(`เข้าระบบด้วย ${account.username} ไม่ได้ (${reply.status})`);
  const cookie = reply.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
  return async (method, path, body) => {
    const answer = await fetch(`${apiUrl}${path}`, {
      method,
      headers: { cookie, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!answer.ok) throw new Error(`${method} ${path} ตอบ ${answer.status}: ${await answer.text()}`);
    return answer.json();
  };
}

async function main() {
  const root = new URL('..', import.meta.url);
  const { databaseUrl, apiUrl } = previewTarget(JSON.parse(readFileSync(new URL('.claude/launch.json', root), 'utf8')));
  const accounts = JSON.parse(readFileSync(new URL('e2e/support/fictional-members.json', root), 'utf8'));
  try {
    await fetch(apiUrl);
  } catch {
    throw new Error(`ต่อ ${apiUrl} ไม่ได้ ให้เปิด preview-api ก่อน`);
  }

  const { PrismaClient } = createRequire(new URL('api/package.json', root))('@prisma/client');
  const db = new PrismaClient({ datasourceUrl: databaseUrl });
  try {
    const members = {};
    for (const [slot, account] of Object.entries(accounts)) {
      const member = await db.member.findUnique({ where: { username: account.username } });
      if (!member) throw new Error(`ฐานทดลองยังไม่มีสมาชิก ${account.username} ให้สร้างด้วย pnpm --filter api member:create ก่อน`);
      members[slot] = member;
    }
    const food = await db.category.findUniqueOrThrow({ where: { key: FOOD_AND_DRINKS_KEY } });
    const tables = await db.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
    const cleared = tables.map((row) => row.tablename).filter((name) => !KEPT_TABLES.includes(name));
    await db.$executeRawUnsafe(`TRUNCATE ${cleared.map((name) => `"${name}"`).join(', ')} RESTART IDENTITY CASCADE`);
    await db.budget.createMany({
      data: Object.entries(FOOD_BUDGET_BAHT).map(([slot, baht]) => ({
        categoryId: food.id,
        scope: 'PERSONAL',
        memberId: members[slot].id,
        effectiveFrom: new Date(BUDGETS_SINCE),
        amountSatang: Number(baht) * BAHT,
        updatedById: members[slot].id,
        updatedAt: new Date(),
      })),
    });

    const callAs = { member1: await sessionOf(apiUrl, accounts.member1), member2: await sessionOf(apiUrl, accounts.member2) };
    const current = await callAs.member1('GET', '/food-budget');
    const previous = await callAs.member1('GET', `/food-budget?cycle=${dayBefore(current.cycle.start)}`);
    const dates = [...previous.members[0].dailyFood, ...current.members[0].dailyFood].map((day) => day.date);
    const meals = mealsOf(dates, current.today);
    for (const meal of meals) {
      await callAs[meal.by]('POST', '/entries', {
        amount: meal.amount,
        categoryId: food.id,
        mealKind: meal.mealKind,
        title: 'ค่ากินสมมุติ',
        date: meal.date,
        splitMethod: meal.split,
        ...(meal.split === 'SOLO' ? { soloMemberId: members[meal.by].id } : {}),
      });
    }
    console.log(`เตรียมฐานทดลองแล้ว: งบค่ากินของสองคน และค่ากิน ${meals.length} รายการ ตั้งแต่ ${dates[0]} ถึง ${current.today}`);
  } finally {
    await db.$disconnect();
  }
}

if (realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
