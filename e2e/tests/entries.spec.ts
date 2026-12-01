import { expect, type Locator, type Page, test } from '@playwright/test';
import { freshHousehold, MEMBER_1, MEMBER_2 } from '../support/household';
import { openTab } from '../support/session';

const FOOD_BUDGET = { amount: '3000', shown: '฿3,000' };

let household: Awaited<ReturnType<typeof freshHousehold>>;

test.beforeEach(async ({ page }) => {
  household = await freshHousehold();
  const login = await page.request.post('/api/auth/login', {
    data: { username: MEMBER_1.username, password: MEMBER_1.password },
  });
  expect(login.ok()).toBe(true);
  for (const member of [household.member1, household.member2]) {
    const budget = await page.request.put(`/api/food-budget/${member.id}`, { data: { amount: FOOD_BUDGET.amount } });
    expect(budget.ok()).toBe(true);
  }
});

async function recordMeal(page: Page, meal: { title: string; amount: string; splitMethod: 'HALF' | 'SOLO' }) {
  const reply = await page.request.post('/api/entries', {
    data: {
      amount: meal.amount,
      categoryId: household.foodCategoryId,
      mealKind: 'MAIN_MEAL',
      title: meal.title,
      splitMethod: meal.splitMethod,
      ...(meal.splitMethod === 'SOLO' ? { soloMemberId: household.member1.id } : {}),
    },
  });
  expect(reply.ok()).toBe(true);
}

function termValue(scope: Locator, term: string): Locator {
  return scope
    .locator('div')
    .filter({ has: scope.page().locator('dt').getByText(term, { exact: true }) })
    .locator('dd')
    .first();
}

async function expectDashboard(page: Page, expected: { expense: string; member1: string; member2: string }) {
  const mainFigures = page.locator('dl').first();
  await expect(termValue(mainFigures, 'รายจ่าย')).toHaveText(expected.expense);
  const byMember = page.locator('section', { has: page.getByRole('heading', { name: 'รายจ่ายรายคน' }) });
  await expect(termValue(byMember, MEMBER_1.displayName).locator('span').first()).toHaveText(expected.member1);
  await expect(termValue(byMember, MEMBER_2.displayName).locator('span').first()).toHaveText(expected.member2);
}

async function expectFoodSpent(page: Page, expected: { member1: string; member2: string }) {
  await expect(page.getByRole('region', { name: `งบค่ากินของ${MEMBER_1.displayName}` })).toContainText(
    `ใช้ไป ${expected.member1} จากงบ ${FOOD_BUDGET.shown}`,
  );
  await expect(page.getByRole('region', { name: `งบค่ากินของ${MEMBER_2.displayName}` })).toContainText(
    `ใช้ไป ${expected.member2} จากงบ ${FOOD_BUDGET.shown}`,
  );
}

async function expectSummariesAfterMoving(
  page: Page,
  expected: { expense: string; member1: string; member2: string },
) {
  await openTab(page, 'หน้าหลัก', '/');
  await expectDashboard(page, expected);
  await openTab(page, 'งบค่ากิน', '/food-budget');
  await expectFoodSpent(page, expected);
}

test('recording a half-split meal shows on the dashboard and the food budget of both members', async ({ page }) => {
  await page.goto('/food-budget');
  await expectFoodSpent(page, { member1: '฿0', member2: '฿0' });
  await openTab(page, 'หน้าหลัก', '/');
  await expectDashboard(page, { expense: '฿0', member1: '฿0', member2: '฿0' });

  await page.getByRole('link', { name: 'บันทึกรายการใหม่' }).click();
  await page.getByLabel('จำนวนเงิน').fill('250');
  await page.getByRole('button', { name: 'อาหารและเครื่องดื่ม' }).click();
  await page.getByRole('button', { name: 'มื้อหลัก' }).click();
  await page.getByLabel('ชื่อรายการ').fill('ข้าวเย็นสมมุติ');
  await page.getByRole('button', { name: 'หารครึ่ง' }).click();
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(page).toHaveURL(/\/entries\?cycle=/);

  await expectSummariesAfterMoving(page, { expense: '฿250', member1: '฿125', member2: '฿125' });
});

test('editing an entry changes the summaries', async ({ page }) => {
  await recordMeal(page, { title: 'ข้าวเย็นสมมุติ', amount: '250', splitMethod: 'HALF' });
  await page.goto('/food-budget');
  await expectFoodSpent(page, { member1: '฿125', member2: '฿125' });
  await openTab(page, 'หน้าหลัก', '/');
  await expectDashboard(page, { expense: '฿250', member1: '฿125', member2: '฿125' });

  await page.getByRole('link', { name: /ข้าวเย็นสมมุติ/ }).click();
  await page.getByRole('link', { name: 'แก้ไข' }).click();
  await page.getByLabel('จำนวนเงิน').fill('400');
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'รายละเอียดรายการ' })).toBeVisible();
  await page.getByRole('link', { name: 'ปิด' }).click();
  await expect(page).toHaveURL(/\/entries\?cycle=/);

  await expectSummariesAfterMoving(page, { expense: '฿400', member1: '฿200', member2: '฿200' });
});

test('deleting an entry changes the summaries', async ({ page }) => {
  await recordMeal(page, { title: 'ข้าวเย็นกินด้วยกัน', amount: '250', splitMethod: 'HALF' });
  await recordMeal(page, { title: 'ข้าวกล่องคนเดียว', amount: '100', splitMethod: 'SOLO' });
  await page.goto('/food-budget');
  await expectFoodSpent(page, { member1: '฿225', member2: '฿125' });
  await openTab(page, 'หน้าหลัก', '/');
  await expectDashboard(page, { expense: '฿350', member1: '฿225', member2: '฿125' });

  await page.getByRole('link', { name: /ข้าวเย็นกินด้วยกัน/ }).click();
  await page.getByRole('button', { name: 'ลบรายการ' }).click();
  await page.getByRole('button', { name: 'ยืนยันลบ' }).click();
  await expect(page).toHaveURL(/\/entries\?cycle=/);

  await expectSummariesAfterMoving(page, { expense: '฿100', member1: '฿100', member2: '฿0' });
});
