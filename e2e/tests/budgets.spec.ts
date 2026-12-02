import { expect, type Page, test } from '@playwright/test';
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

function travelBudget(page: Page) {
  return page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'แก้งบเดินทางสมมุติ' }) });
}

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

test('a budget set for one member of another category shows how far over it they went', async ({ page }) => {
  await page.goto('/budgets');
  await expect(page.getByText('ยังไม่มีงบของหมวดอื่นในรอบบัญชีนี้')).toBeVisible();

  await page.getByRole('button', { name: 'เพิ่มงบ' }).click();
  const panel = page.getByRole('dialog', { name: 'เพิ่มงบ' });
  await panel.getByRole('button', { name: 'เดินทางสมมุติ' }).click();
  await panel.getByLabel(`งบของ${MEMBER_1.displayName}`).fill('500');
  await panel.getByRole('button', { name: 'บันทึกงบ' }).click();

  await expect(panel).toBeHidden();
  await expect(travelBudget(page)).toContainText(`${MEMBER_1.displayName}ใช้ไป ฿0 จาก ฿500`);
  await expect(travelBudget(page)).toContainText('เหลือ ฿500');
  await expect(travelBudget(page)).not.toContainText(MEMBER_2.displayName);

  await page.getByRole('button', { name: 'บันทึกรายการใหม่' }).click();
  const recordPanel = page.getByRole('dialog', { name: 'บันทึกรายการ' });
  await recordPanel.getByLabel('จำนวนเงิน').fill('1240');
  await recordPanel.getByRole('button', { name: 'เดินทางสมมุติ' }).click();
  await recordPanel.getByLabel('ชื่อรายการ').fill('ค่ารถสมมุติ');
  await recordPanel.getByRole('button', { name: 'หารครึ่ง' }).click();
  await recordPanel.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(recordPanel).toBeHidden();

  await expect(travelBudget(page)).toContainText('ใช้ไป ฿620 จาก ฿500');
  await expect(travelBudget(page).getByText('เกินงบ ฿120')).toBeVisible();

  await openTab(page, 'หน้าหลัก', '/');
  const overBudgetRow = page.getByRole('link', { name: /หมวดที่เกินงบ/ });
  await expect(overBudgetRow).toContainText('เดินทางสมมุติ');
  await expect(overBudgetRow).toContainText('เกินงบ ฿120');
  await overBudgetRow.click();
  await expect(page).toHaveURL(/\/budgets/);
  await expect(travelBudget(page).getByText('เกินงบ ฿120')).toBeVisible();
});

test('the home screen has no over-budget row while every budget is within it', async ({ page }) => {
  const budget = await page.request.put(`/api/budgets/${travelId}`, {
    data: { members: [{ memberId: household.member1.id, amount: '500' }] },
  });
  expect(budget.ok()).toBe(true);

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'งบค่ากิน' })).toBeVisible();
  await expect(page.getByRole('link', { name: /หมวดที่เกินงบ/ })).toHaveCount(0);
});

test('a household budget counts the full amount of a shared expense in one bar', async ({ page }) => {
  await page.goto('/budgets');
  await page.getByRole('button', { name: 'เพิ่มงบ' }).click();
  const panel = page.getByRole('dialog', { name: 'เพิ่มงบ' });
  await panel.getByRole('button', { name: 'เดินทางสมมุติ' }).click();
  await panel.getByRole('button', { name: 'งบรวมของบ้าน' }).click();
  await panel.getByLabel('งบของทั้งบ้าน').fill('1000');
  await panel.getByRole('button', { name: 'บันทึกงบ' }).click();
  await expect(panel).toBeHidden();
  await expect(travelBudget(page)).toContainText('ทั้งบ้านใช้ไป ฿0 จาก ฿1,000');

  await page.getByRole('button', { name: 'บันทึกรายการใหม่' }).click();
  const recordPanel = page.getByRole('dialog', { name: 'บันทึกรายการ' });
  await recordPanel.getByLabel('จำนวนเงิน').fill('1240');
  await recordPanel.getByRole('button', { name: 'เดินทางสมมุติ' }).click();
  await recordPanel.getByLabel('ชื่อรายการ').fill('ค่ารถสมมุติ');
  await recordPanel.getByRole('button', { name: 'หารครึ่ง' }).click();
  await recordPanel.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await expect(recordPanel).toBeHidden();

  await expect(travelBudget(page)).toContainText('ใช้ไป ฿1,240 จาก ฿1,000');
  await expect(travelBudget(page).getByText('เกินงบ ฿240')).toBeVisible();
  await expect(travelBudget(page)).not.toContainText(MEMBER_1.displayName);

  await page.getByRole('button', { name: 'แก้งบเดินทางสมมุติ' }).click();
  const editPanel = page.getByRole('dialog', { name: 'แก้งบเดินทางสมมุติ' });
  await expect(editPanel.getByRole('button', { name: 'งบรวมของบ้าน' })).toHaveAttribute('aria-pressed', 'true');
  await expect(editPanel.getByLabel('งบของทั้งบ้าน')).toHaveValue('1000');
});

test('a budget shows its daily allowance only once the switch is on', async ({ page }) => {
  await page.goto('/budgets');
  await page.getByRole('button', { name: 'เพิ่มงบ' }).click();
  const panel = page.getByRole('dialog', { name: 'เพิ่มงบ' });
  await panel.getByRole('button', { name: 'เดินทางสมมุติ' }).click();
  await panel.getByLabel(`งบของ${MEMBER_1.displayName}`).fill('2800');
  await expect(panel.getByRole('switch', { name: 'เปิดงบต่อวัน' })).toHaveAttribute('aria-checked', 'false');
  await panel.getByRole('button', { name: 'บันทึกงบ' }).click();
  await expect(panel).toBeHidden();
  await expect(travelBudget(page)).toContainText('เหลือ ฿2,800');
  await expect(travelBudget(page)).not.toContainText('งบต่อวัน');
  await expect(travelBudget(page)).not.toContainText('เส้น');

  await page.getByRole('button', { name: 'แก้งบเดินทางสมมุติ' }).click();
  const editPanel = page.getByRole('dialog', { name: 'แก้งบเดินทางสมมุติ' });
  await editPanel.getByRole('switch', { name: 'เปิดงบต่อวัน' }).click();
  await editPanel.getByRole('button', { name: 'บันทึกงบ' }).click();
  await expect(editPanel).toBeHidden();

  await expect(travelBudget(page)).toContainText(/งบต่อวัน ฿[\d,.]+ · ใช้ได้วันละ ฿[\d,.]+/);
  await expect(travelBudget(page)).toContainText(/ต่ำกว่าเส้น ฿[\d,.]+/);
  await page.getByRole('button', { name: 'แก้งบเดินทางสมมุติ' }).click();
  await expect(editPanel.getByRole('switch', { name: 'เปิดงบต่อวัน' })).toHaveAttribute('aria-checked', 'true');
});

test('tapping a budget changes it for both members, and removing it asks first', async ({ page }) => {
  const budget = await page.request.put(`/api/budgets/${travelId}`, {
    data: { members: [{ memberId: household.member1.id, amount: '500' }] },
  });
  expect(budget.ok()).toBe(true);
  await page.goto('/budgets');

  await page.getByRole('button', { name: 'แก้งบเดินทางสมมุติ' }).click();
  const panel = page.getByRole('dialog', { name: 'แก้งบเดินทางสมมุติ' });
  await expect(panel.getByLabel(`งบของ${MEMBER_1.displayName}`)).toHaveValue('500');
  await panel.getByLabel(`งบของ${MEMBER_2.displayName}`).fill('300');
  await panel.getByRole('button', { name: 'บันทึกงบ' }).click();
  await expect(panel).toBeHidden();
  await expect(travelBudget(page)).toContainText(`${MEMBER_2.displayName}ใช้ไป ฿0 จาก ฿300`);

  await page.getByRole('button', { name: 'แก้งบเดินทางสมมุติ' }).click();
  await panel.getByRole('button', { name: 'ลบงบ' }).click();
  await expect(panel.getByRole('group', { name: 'ยืนยันการลบงบ' })).toBeVisible();
  await panel.getByRole('button', { name: 'ยืนยันลบ' }).click();

  await expect(panel).toBeHidden();
  await expect(travelBudget(page)).toHaveCount(0);
  await expect(page.getByText('ยังไม่มีงบของหมวดอื่นในรอบบัญชีนี้')).toBeVisible();
});

test('a cycle that has ended shows its budgets without letting them change, and the next cycle can still change', async ({ page }) => {
  await page.goto('/budgets');
  await page.getByRole('link', { name: 'รอบบัญชีก่อนหน้า' }).click();

  await expect(page.getByText('รอบบัญชีที่จบแล้วแก้งบไม่ได้')).toBeVisible();
  await expect(page.getByRole('button', { name: 'เพิ่มงบ' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'บันทึกงบ' })).toHaveCount(0);

  await page.goto('/budgets');
  await page.getByRole('link', { name: 'รอบบัญชีถัดไป' }).click();
  await expect(page.getByRole('button', { name: 'เพิ่มงบ' })).toBeVisible();
});

test('the top menu on a large screen calls the tab งบ too', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  await openTab(page, 'งบ', '/budgets');
});
