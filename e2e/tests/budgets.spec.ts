import { expect, test } from '@playwright/test';
import { freshHousehold, MEMBER_1, MEMBER_2 } from '../support/household';
import { openTab } from '../support/session';

let household: Awaited<ReturnType<typeof freshHousehold>>;
let travelId: string;

test.beforeEach(async ({ page }) => {
  household = await freshHousehold();
  const login = await page.request.post('/api/auth/login', {
    data: { username: MEMBER_1.username, password: MEMBER_1.password },
  });
  expect(login.ok()).toBe(true);
  const travel = await page.request.post('/api/categories', { data: { kind: 'EXPENSE', name: 'เดินทางสมมุติ' } });
  expect(travel.ok()).toBe(true);
  travelId = (await travel.json()).category.id;
});

test('the budgets tab is called งบ, and the old food budget address leads to it', async ({ page }) => {
  await page.goto('/food-budget');
  await expect(page).toHaveURL(/\/budgets$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('งบ');

  await page.goto('/food-budget?cycle=2026-01-15');
  await expect(page).toHaveURL(/\/budgets\?cycle=2026-01-15$/);

  await page.goto('/');
  await openTab(page, 'งบ', '/budgets');
  await expect(page.getByRole('heading', { name: 'งบค่ากิน', level: 2 })).toBeVisible();
});

test('a member without a food budget sets one from the panel and sees what they can still eat today', async ({ page }) => {
  await page.goto('/budgets');
  const budget = page.getByRole('region', { name: `งบค่ากินของ${MEMBER_1.displayName}`, exact: true });
  await expect(budget).toContainText('ยังไม่ได้ตั้งงบค่ากิน');

  await budget.getByRole('button', { name: 'ตั้งงบค่ากิน' }).click();
  const panel = page.getByRole('dialog', { name: `งบค่ากินของ${MEMBER_1.displayName}` });
  await panel.getByRole('textbox').fill('3000');
  await panel.getByRole('button', { name: 'บันทึกงบ' }).click();

  await expect(panel).toBeHidden();
  await expect(budget).toContainText('วันนี้กินได้อีก');
  await expect(budget).toContainText(/กินแล้ว ฿0 จากงบต่อวัน ฿[\d,.]+/);
  await expect(budget).toContainText('ใช้ไป ฿0 จากงบ ฿3,000');
});

test('changing the food budget from the cycle budget card changes the numbers on the screen', async ({ page }) => {
  const set = await page.request.put(`/api/food-budget/${household.member1.id}`, { data: { amount: '3000' } });
  expect(set.ok()).toBe(true);
  await page.goto('/budgets');
  const budget = page.getByRole('region', { name: `งบค่ากินของ${MEMBER_1.displayName}`, exact: true });
  const cycleBudget = budget.getByRole('region', { name: 'งบของรอบ' });
  await expect(cycleBudget).toContainText('ใช้ไป ฿0 จากงบ ฿3,000');
  const dailyAllowanceBefore = await budget.getByText(/จากงบต่อวัน ฿[\d,.]+/).first().innerText();
  await expect(page.getByRole('button', { name: 'บันทึกงบ' })).toBeHidden();

  await cycleBudget.getByRole('button', { name: 'แก้งบ' }).click();
  const panel = page.getByRole('dialog', { name: `งบค่ากินของ${MEMBER_1.displayName}` });
  await expect(panel.getByRole('textbox')).toHaveValue('3000');
  await panel.getByRole('textbox').fill('6000');
  await panel.getByRole('button', { name: 'บันทึกงบ' }).click();

  await expect(panel).toBeHidden();
  await expect(cycleBudget).toContainText('ใช้ไป ฿0 จากงบ ฿6,000');
  await expect(budget.getByRole('img', { name: `งบค่ากินของ${MEMBER_1.displayName}: ใช้ไป ฿0, เหลือ ฿6,000` })).toBeVisible();
  await expect(budget.getByText(/จากงบต่อวัน ฿[\d,.]+/).first()).not.toHaveText(dailyAllowanceBefore);
});

test('the budgets screen opens on the member who is logged in, and the other member is one tab away', async ({ page }) => {
  for (const member of [household.member1, household.member2]) {
    const budget = await page.request.put(`/api/food-budget/${member.id}`, { data: { amount: '3000' } });
    expect(budget.ok()).toBe(true);
  }
  const meal = await page.request.post('/api/entries', {
    data: {
      amount: '500',
      categoryId: household.foodCategoryId,
      mealKind: 'MAIN_MEAL',
      title: 'ข้าวเย็นสมมุติ',
      splitMethod: 'SOLO',
      soloMemberId: household.member1.id,
    },
  });
  expect(meal.ok()).toBe(true);
  await page.goto('/budgets');

  const tabs = page.getByRole('tablist', { name: 'งบค่ากินของใคร' });
  await expect(tabs.getByRole('tab', { name: MEMBER_1.displayName })).toHaveAttribute('aria-selected', 'true');
  const mine = page.getByRole('region', { name: `งบค่ากินของ${MEMBER_1.displayName}`, exact: true });
  await expect(mine).toContainText('วันนี้กินเกิน');
  await expect(mine).toContainText(/กินแล้ว ฿500 จากงบต่อวัน ฿[\d,.]+/);
  await expect(mine).toContainText(/เมื่อวาน/);

  await tabs.getByRole('tab', { name: MEMBER_2.displayName }).click();
  await expect(mine).toHaveCount(0);
  const theirs = page.getByRole('region', { name: `งบค่ากินของ${MEMBER_2.displayName}`, exact: true });
  await expect(theirs).toContainText('วันนี้กินได้อีก');
  await expect(theirs).toContainText(/กินแล้ว ฿0 จากงบต่อวัน ฿[\d,.]+/);
});

test('budgets of other categories stay off the budgets screen and the home screen, even when one is over', async ({ page }) => {
  const budget = await page.request.put(`/api/budgets/${travelId}`, {
    data: { members: [{ memberId: household.member1.id, amount: '500' }] },
  });
  expect(budget.ok()).toBe(true);
  const fare = await page.request.post('/api/entries', {
    data: { amount: '620', categoryId: travelId, title: 'ค่ารถสมมุติ', splitMethod: 'SOLO', soloMemberId: household.member1.id },
  });
  expect(fare.ok()).toBe(true);

  await page.goto('/budgets');
  await expect(page.getByRole('heading', { name: 'งบค่ากิน', level: 2 })).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('เดินทางสมมุติ');
  await expect(page.getByRole('button', { name: 'เพิ่มงบ' })).toHaveCount(0);

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'งบค่ากิน' })).toBeVisible();
  await expect(page.getByRole('link', { name: /หมวดที่เกินงบ/ })).toHaveCount(0);
});

test('a cycle that has ended shows its food budget without letting it change, and the next cycle can still change', async ({ page }) => {
  await page.goto('/budgets');
  await page.getByRole('link', { name: 'รอบบัญชีก่อนหน้า' }).click();

  await expect(page.getByRole('main')).toContainText('รอบนี้ไม่ได้ตั้งงบค่ากิน');
  await expect(page.getByRole('button', { name: 'ตั้งงบค่ากิน' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'แก้งบ' })).toHaveCount(0);

  await page.goto('/budgets');
  await page.getByRole('link', { name: 'รอบบัญชีถัดไป' }).click();
  await expect(page.getByRole('button', { name: 'ตั้งงบค่ากิน' })).toBeVisible();
});

test('the top menu on a large screen calls the tab งบ too', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  await openTab(page, 'งบ', '/budgets');
});
