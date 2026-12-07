import { expect, test } from '@playwright/test';
import { freshHousehold, MEMBER_1, MEMBER_2 } from '../support/household';

test.beforeEach(async ({ page }) => {
  await freshHousehold();
  const login = await page.request.post('/api/auth/login', {
    data: { username: MEMBER_1.username, password: MEMBER_1.password },
  });
  expect(login.ok()).toBe(true);
  const housing = await page.request.post('/api/categories', { data: { kind: 'EXPENSE', name: 'ที่พักสมมุติ' } });
  expect(housing.ok()).toBe(true);
});

test('the fixed costs screen is reached from the budgets screen, not from the main menu', async ({ page }) => {
  await page.goto('/budgets');
  const menu = page.getByRole('navigation', { name: 'เมนูหลัก' });
  await expect(menu.getByRole('link')).toHaveText(['หน้าหลัก', 'รายการ', 'งบ', 'สรุปปี', 'ตั้งค่า']);

  await page.getByRole('main').getByRole('link', { name: /ค่าใช้จ่ายคงที่/ }).click();

  await expect(page).toHaveURL('/budgets/fixed-costs');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ค่าใช้จ่ายคงที่');
  await expect(menu.getByRole('link', { name: 'งบ', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('region', { name: 'รายการประจำ' })).toContainText('ยังไม่มีรายการประจำ');
  await expect(page.getByRole('region', { name: 'บ้านต้องจ่ายรอบบัญชีละ' })).toContainText('฿0');

  await page.getByRole('link', { name: 'งบ', exact: true }).first().click();
  await expect(page).toHaveURL('/budgets');
});

test('adding a halved recurring entry changes what the household and each member must pay', async ({ page }) => {
  await page.goto('/budgets/fixed-costs');
  const plan = page.getByRole('region', { name: 'บ้านต้องจ่ายรอบบัญชีละ' });
  await expect(plan).toContainText(`${MEMBER_1.displayName}฿0`);

  await page.getByRole('button', { name: 'เพิ่มรายการประจำ' }).click();
  const panel = page.getByRole('dialog', { name: 'เพิ่มรายการประจำ' });
  await expect(panel.getByRole('button', { name: 'บันทึก', exact: true })).toBeDisabled();
  await panel.getByLabel('จำนวนเงินต่อรอบบัญชี').fill('12000.01');
  await panel.getByRole('button', { name: 'ที่พักสมมุติ' }).click();
  await panel.getByLabel('ชื่อรายการประจำ').fill('ค่าคอนโดสมมุติ');
  await panel.getByRole('button', { name: 'หารครึ่ง' }).click();
  await panel.getByRole('button', { name: 'บันทึก', exact: true }).click();

  await expect(panel).toBeHidden();
  await expect(plan).toContainText('฿12,000.01');
  await expect(plan.getByRole('definition')).toHaveText(['฿6,000.01', '฿6,000']);
  await expect(plan.getByRole('term')).toHaveText([MEMBER_1.displayName, MEMBER_2.displayName]);
  const recurringEntries = page.getByRole('region', { name: 'รายการประจำ' });
  await expect(recurringEntries).toContainText('ค่าคอนโดสมมุติ');
  await expect(recurringEntries).toContainText('ที่พักสมมุติ · หารครึ่ง');
  await expect(recurringEntries.getByRole('list', { name: 'ส่วนแบ่งของค่าคอนโดสมมุติ' })).toContainText('฿6,000.01');

  await page.goto('/entries');
  await expect(page.getByRole('main')).not.toContainText('ค่าคอนโดสมมุติ');
});
