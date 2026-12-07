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

async function foodBudgetOf(page: Page, memberName: string): Promise<Locator> {
  await page.getByRole('tablist', { name: 'งบค่ากินของใคร' }).getByRole('tab', { name: memberName }).click();
  return page.getByRole('region', { name: `งบค่ากินของ${memberName}`, exact: true });
}

async function expectFoodSpent(page: Page, expected: { member1: string; member2: string }) {
  await expect(await foodBudgetOf(page, MEMBER_1.displayName)).toContainText(`ใช้ไป ${expected.member1} จากงบ ${FOOD_BUDGET.shown}`);
  await expect(await foodBudgetOf(page, MEMBER_2.displayName)).toContainText(`ใช้ไป ${expected.member2} จากงบ ${FOOD_BUDGET.shown}`);
}

async function expectSummariesAfterMoving(
  page: Page,
  expected: { expense: string; member1: string; member2: string },
) {
  await openTab(page, 'หน้าหลัก', '/');
  await expectDashboard(page, expected);
  await openTab(page, 'งบ', '/budgets');
  await expectFoodSpent(page, expected);
}

test('recording a half-split meal shows on the dashboard and the food budget of both members', async ({ page }) => {
  await page.goto('/budgets');
  await expectFoodSpent(page, { member1: '฿0', member2: '฿0' });
  await openTab(page, 'หน้าหลัก', '/');
  await expectDashboard(page, { expense: '฿0', member1: '฿0', member2: '฿0' });

  await page.getByRole('button', { name: 'บันทึกรายการใหม่' }).click();
  const panel = page.getByRole('dialog', { name: 'บันทึกรายการ' });
  await panel.getByLabel('จำนวนเงิน').fill('250');
  await panel.getByRole('button', { name: 'อาหารและเครื่องดื่ม' }).click();
  await panel.getByRole('button', { name: 'มื้อหลัก' }).click();
  await panel.getByLabel('ชื่อรายการ').fill('ข้าวเย็นสมมุติ');
  await panel.getByRole('button', { name: 'หารครึ่ง' }).click();
  await panel.getByRole('button', { name: 'บันทึก', exact: true }).click();

  await expect(panel).toBeHidden();
  await expect(page).toHaveURL(/\/(\?.*)?$/);
  await expectDashboard(page, { expense: '฿250', member1: '฿125', member2: '฿125' });
  await openTab(page, 'งบ', '/budgets');
  await expectFoodSpent(page, { member1: '฿125', member2: '฿125' });
});

test('an entry recorded from the entries list shows at the top marked as just recorded', async ({ page }) => {
  await recordMeal(page, { title: 'ข้าวเช้าสมมุติ', amount: '60', splitMethod: 'SOLO' });
  await page.goto('/entries');

  await page.getByRole('button', { name: 'บันทึกรายการใหม่' }).click();
  const panel = page.getByRole('dialog', { name: 'บันทึกรายการ' });
  await panel.getByLabel('จำนวนเงิน').fill('90');
  await panel.getByRole('button', { name: 'อาหารและเครื่องดื่ม' }).click();
  await panel.getByRole('button', { name: 'ขนมและเครื่องดื่ม' }).click();
  await panel.getByLabel('ชื่อรายการ').fill('กาแฟสมมุติ');
  await panel.getByRole('button', { name: 'บันทึก', exact: true }).click();

  await expect(panel).toBeHidden();
  await expect(page).toHaveURL(/\/entries\?cycle=.*&recorded=/);
  const rows = page.getByRole('listitem');
  await expect(rows.first()).toContainText('กาแฟสมมุติ');
  await expect(rows.first()).toContainText('เพิ่งบันทึก');
  await expect(rows.filter({ hasText: 'ข้าวเช้าสมมุติ' })).not.toContainText('เพิ่งบันทึก');
});

test('editing an entry changes the summaries', async ({ page }) => {
  await recordMeal(page, { title: 'ข้าวเย็นสมมุติ', amount: '250', splitMethod: 'HALF' });
  await page.goto('/budgets');
  await expectFoodSpent(page, { member1: '฿125', member2: '฿125' });
  await openTab(page, 'หน้าหลัก', '/');
  await expectDashboard(page, { expense: '฿250', member1: '฿125', member2: '฿125' });

  await page.getByRole('link', { name: /ข้าวเย็นสมมุติ/ }).first().click();
  await page.getByRole('button', { name: 'แก้ไข' }).click();
  const panel = page.getByRole('dialog', { name: 'แก้ไขรายการ' });
  await expect(panel.getByLabel('จำนวนเงิน')).toHaveValue('250');
  await expect(panel.getByLabel('ชื่อรายการ')).toHaveValue('ข้าวเย็นสมมุติ');
  await expect(panel.getByRole('button', { name: 'อาหารและเครื่องดื่ม' })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByRole('button', { name: 'มื้อหลัก' })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByRole('button', { name: 'หารครึ่ง' })).toHaveAttribute('aria-pressed', 'true');
  await panel.getByLabel('จำนวนเงิน').fill('400');
  await panel.getByRole('button', { name: 'บันทึก', exact: true }).click();

  await expect(panel).toBeHidden();
  await expect(page.getByRole('heading', { name: 'รายละเอียดรายการ' })).toBeVisible();
  await expect(page.getByText('฿400', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'ปิด' }).click();
  await expect(page).toHaveURL(/\/entries\?cycle=/);

  await expectSummariesAfterMoving(page, { expense: '฿400', member1: '฿200', member2: '฿200' });
});

test('deleting an entry changes the summaries', async ({ page }) => {
  await recordMeal(page, { title: 'ข้าวเย็นกินด้วยกัน', amount: '250', splitMethod: 'HALF' });
  await recordMeal(page, { title: 'ข้าวกล่องคนเดียว', amount: '100', splitMethod: 'SOLO' });
  await page.goto('/budgets');
  await expectFoodSpent(page, { member1: '฿225', member2: '฿125' });
  await openTab(page, 'หน้าหลัก', '/');
  await expectDashboard(page, { expense: '฿350', member1: '฿225', member2: '฿125' });

  await page.getByRole('link', { name: /ข้าวเย็นกินด้วยกัน/ }).first().click();
  await page.getByRole('button', { name: 'ลบรายการ' }).click();
  await page.getByRole('button', { name: 'ยืนยันลบ' }).click();
  await expect(page).toHaveURL(/\/entries\?cycle=/);

  await expectSummariesAfterMoving(page, { expense: '฿100', member1: '฿100', member2: '฿0' });
});

test('the record panel takes focus, closes with Escape or its close button, and hands focus back', async ({ page }) => {
  await page.goto('/');
  const openButton = page.getByRole('button', { name: 'บันทึกรายการใหม่' });
  const panel = page.getByRole('dialog', { name: 'บันทึกรายการ' });

  await openButton.click();
  await expect(panel.getByLabel('จำนวนเงิน')).toBeVisible();
  await expect.poll(() => panel.evaluate((dialog) => dialog.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(openButton).toBeFocused();

  await openButton.click();
  await panel.getByRole('button', { name: 'ปิด' }).click();
  await expect(panel).toBeHidden();
  await expect(openButton).toBeFocused();
  await expect(page).toHaveURL(/\/$/);
});

test('a save that cannot reach the server keeps the panel open with everything typed', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'บันทึกรายการใหม่' }).click();
  const panel = page.getByRole('dialog', { name: 'บันทึกรายการ' });
  await panel.getByLabel('จำนวนเงิน').fill('75');
  await panel.getByRole('button', { name: 'อาหารและเครื่องดื่ม' }).click();
  await panel.getByRole('button', { name: 'มื้อหลัก' }).click();
  await panel.getByLabel('ชื่อรายการ').fill('ข้าวมันไก่สมมุติ');

  await page.route('**/api/entries', (route) => route.abort('internetdisconnected'));
  await panel.getByRole('button', { name: 'บันทึก', exact: true }).click();

  await expect(panel.getByRole('alert')).toContainText('ข้อมูลที่กรอกยังอยู่');
  await expect(panel).toBeVisible();
  await expect(panel.getByLabel('จำนวนเงิน')).toHaveValue('75');
  await expect(panel.getByLabel('ชื่อรายการ')).toHaveValue('ข้าวมันไก่สมมุติ');

  await page.unroute('**/api/entries');
  await panel.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(panel).toBeHidden();
  await expectDashboard(page, { expense: '฿75', member1: '฿75', member2: '฿0' });
});

test('a meal recorded from the budgets screen updates that screen without leaving it', async ({ page }) => {
  await page.goto('/budgets');
  await expectFoodSpent(page, { member1: '฿0', member2: '฿0' });

  await page.getByRole('button', { name: 'บันทึกรายการใหม่' }).click();
  const panel = page.getByRole('dialog', { name: 'บันทึกรายการ' });
  await panel.getByLabel('จำนวนเงิน').fill('180');
  await panel.getByRole('button', { name: 'อาหารและเครื่องดื่ม' }).click();
  await panel.getByRole('button', { name: 'มื้อหลัก' }).click();
  await panel.getByLabel('ชื่อรายการ').fill('ส้มตำสมมุติ');
  await panel.getByRole('button', { name: 'หารครึ่ง' }).click();
  await panel.getByRole('button', { name: 'บันทึก', exact: true }).click();

  await expect(panel).toBeHidden();
  await expect(page).toHaveURL(/\/budgets$/);
  await expectFoodSpent(page, { member1: '฿90', member2: '฿90' });
});

function satangOf(baht: string): number {
  return Math.round(Number(baht.replace(/[฿,]/g, '')) * 100);
}

test('with reduced motion, a meal recorded from the budgets screen drops the today figure at once, without counting', async ({ page }) => {
  await page.goto('/budgets');
  const budget = page.getByRole('region', { name: `งบค่ากินของ${MEMBER_1.displayName}`, exact: true });
  const figure = budget.getByText('วันนี้กินได้อีก', { exact: true }).locator('xpath=following-sibling::p[1]/span[@aria-hidden="true"]');
  const dailyAllowanceSatang = satangOf(await figure.innerText());
  await expect(budget).toContainText('กินแล้ว ฿0 จากงบต่อวัน');

  await page.getByRole('button', { name: 'บันทึกรายการใหม่' }).click();
  const panel = page.getByRole('dialog', { name: 'บันทึกรายการ' });
  await panel.getByLabel('จำนวนเงิน').fill('20');
  await panel.getByRole('button', { name: 'อาหารและเครื่องดื่ม' }).click();
  await panel.getByRole('button', { name: 'ขนมและเครื่องดื่ม' }).click();
  await panel.getByLabel('ชื่อรายการ').fill('น้ำสมมุติ');
  await panel.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(panel).toBeHidden();

  await expect(budget).toContainText('กินแล้ว ฿20 จากงบต่อวัน');
  expect(satangOf(await figure.innerText())).toBe(dailyAllowanceSatang - 20 * 100);
});

async function savedOn(budget: Locator): Promise<number> {
  return satangOf(await termValue(budget, 'รอบนี้ประหยัดได้').innerText());
}

test('a meal eaten today lowers what is left on the food budget bar of both screens, and leaves what was saved', async ({ page }) => {
  await page.goto('/budgets');
  const budget = page.getByRole('region', { name: `งบค่ากินของ${MEMBER_1.displayName}`, exact: true });
  const savedBefore = await savedOn(budget);

  await recordMeal(page, { title: 'ขนมสมมุติ', amount: '50', splitMethod: 'SOLO' });
  await page.reload();

  await expect(budget).toContainText('ใช้ไป ฿50 จากงบ');
  await expect(budget.getByRole('img', { name: `งบค่ากินของ${MEMBER_1.displayName}: ใช้ไป ฿50, เหลือ ฿2,950` })).toBeVisible();
  expect(await savedOn(budget)).toBe(savedBefore);

  await page.goto('/');
  await expect(page.getByRole('img', { name: `งบค่ากินของ${MEMBER_1.displayName}: ใช้ไป ฿50, เหลือ ฿2,950` })).toBeVisible();
  const todaysFood = page.getByRole('link', { name: `ค่ากินวันนี้ของ${MEMBER_1.displayName} ดูงบค่ากิน` });
  await expect(todaysFood).toContainText(/วันนี้ยังใช้ได้อีก ฿[\d,.]+/);
  await expect(todaysFood).toContainText(/งบต่อวัน ฿[\d,.]+/);
  await expect(todaysFood).not.toContainText('ใช้ได้วันละ');
});

test('the daily list on the budgets screen opens to every day with today first and not yet counted, and no words of the old rule', async ({ page }) => {
  await recordMeal(page, { title: 'ขนมสมมุติ', amount: '50', splitMethod: 'SOLO' });
  await page.goto('/budgets');
  const budget = page.getByRole('region', { name: `งบค่ากินของ${MEMBER_1.displayName}`, exact: true });
  const daily = budget.getByRole('region', { name: 'ค่ากินรายวัน' });
  await expect(daily.getByRole('figure', { name: 'ค่ากินแต่ละวันเทียบกับงบต่อวัน' })).toContainText(/กินแล้ว ฿50 จากงบต่อวัน ฿[\d,.]+/);

  const toggle = daily.getByRole('button', { name: /^ดูรายวัน \(\d+ วัน\)$/ });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(daily.getByRole('listitem')).toHaveCount(0);
  await toggle.click();

  await expect(daily.getByRole('button', { name: 'ซ่อนรายวัน' })).toHaveAttribute('aria-expanded', 'true');
  const today = daily.getByRole('listitem').first();
  await expect(today).toContainText('วันนี้');
  await expect(today).toContainText('กินแล้ว ฿50');
  await expect(today).toContainText('ยังไม่นับ จนกว่าจะจบวัน');
  for (const word of ['งบที่ยังใช้ได้', 'เติมคืน', 'หักออก', 'ใช้ได้วันละ', 'เส้น']) {
    await expect(budget).not.toContainText(word);
  }
  await expect(budget.getByRole('figure', { name: /ค่ากินสะสม/ })).toHaveCount(0);
});
