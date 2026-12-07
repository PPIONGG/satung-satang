import { expect, type Page, test } from '@playwright/test';
import { freshHousehold, MEMBER_1, MEMBER_2 } from '../support/household';

let housingId: string;

async function addRecurringEntry(page: Page, fields: { title: string; amount: string }) {
  const added = await page.request.post('/api/recurring-entries', { data: { ...fields, categoryId: housingId, splitMethod: 'HALF' } });
  expect(added.ok()).toBe(true);
}

test.beforeEach(async ({ page }) => {
  await freshHousehold();
  const login = await page.request.post('/api/auth/login', {
    data: { username: MEMBER_1.username, password: MEMBER_1.password },
  });
  expect(login.ok()).toBe(true);
  const housing = await page.request.post('/api/categories', { data: { kind: 'EXPENSE', name: 'ที่พักสมมุติ' } });
  expect(housing.ok()).toBe(true);
  housingId = (await housing.json()).category.id;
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
  await expect(recurringEntries.getByRole('button', { name: /ค่าคอนโดสมมุติ/ })).toHaveAccessibleName(
    `แก้ไข ค่าคอนโดสมมุติ ฿12,000.01, ที่พักสมมุติ, หารครึ่ง, ${MEMBER_1.displayName} ฿6,000.01, ${MEMBER_2.displayName} ฿6,000`,
  );

  await page.goto('/entries');
  await expect(page.getByRole('main')).not.toContainText('ค่าคอนโดสมมุติ');
});

test('editing a recurring entry from its row changes what the household and each member must pay', async ({ page }) => {
  await addRecurringEntry(page, { title: 'ค่าคอนโดสมมุติ', amount: '12000' });
  await page.goto('/budgets/fixed-costs');
  const plan = page.getByRole('region', { name: 'บ้านต้องจ่ายรอบบัญชีละ' });
  await expect(plan.getByRole('definition')).toHaveText(['฿6,000', '฿6,000']);

  await page.getByRole('button', { name: /ค่าคอนโดสมมุติ/ }).click();
  const panel = page.getByRole('dialog', { name: 'แก้ไขรายการประจำ' });
  await expect(panel.getByLabel('จำนวนเงินต่อรอบบัญชี')).toHaveValue('12000');
  await expect(panel.getByLabel('ชื่อรายการประจำ')).toHaveValue('ค่าคอนโดสมมุติ');
  await expect(panel.getByRole('button', { name: 'ที่พักสมมุติ' })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByRole('button', { name: 'หารครึ่ง' })).toHaveAttribute('aria-pressed', 'true');
  await panel.getByLabel('จำนวนเงินต่อรอบบัญชี').fill('13000');
  await panel.getByLabel('ชื่อรายการประจำ').fill('ค่าคอนโดขึ้นราคาสมมุติ');
  await panel.getByRole('button', { name: 'คนเดียว', exact: true }).click();
  await panel.getByRole('button', { name: `ของ${MEMBER_2.displayName}` }).click();
  await panel.getByRole('button', { name: 'บันทึก', exact: true }).click();

  await expect(panel).toBeHidden();
  await expect(plan).toContainText('฿13,000');
  await expect(plan.getByRole('definition')).toHaveText(['฿0', '฿13,000']);
  await expect(page.getByRole('button', { name: /ค่าคอนโดขึ้นราคาสมมุติ/ })).toHaveAccessibleName(
    `แก้ไข ค่าคอนโดขึ้นราคาสมมุติ ฿13,000, ที่พักสมมุติ, ของ${MEMBER_2.displayName}คนเดียว`,
  );
});

test('stopping a recurring entry lowers the total and keeps it on the screen, and using it again raises the total', async ({ page }) => {
  await addRecurringEntry(page, { title: 'ค่าคอนโดสมมุติ', amount: '12000' });
  await addRecurringEntry(page, { title: 'ค่าฟิตเนสสมมุติ', amount: '1500' });
  await page.goto('/budgets/fixed-costs');
  const plan = page.getByRole('region', { name: 'บ้านต้องจ่ายรอบบัญชีละ' });
  await expect(plan).toContainText('฿13,500');
  const stopped = page.getByRole('region', { name: 'หยุดแล้ว ไม่ถูกนับในค่าใช้จ่ายคงที่' });
  await expect(stopped).toHaveCount(0);

  await page.getByRole('button', { name: /ค่าฟิตเนสสมมุติ/ }).click();
  const panel = page.getByRole('dialog', { name: 'แก้ไขรายการประจำ' });
  await panel.getByLabel('จำนวนเงินต่อรอบบัญชี').fill('1600');
  await expect(panel.getByRole('button', { name: 'หยุดรายการประจำ' })).toBeDisabled();
  await panel.getByLabel('จำนวนเงินต่อรอบบัญชี').fill('1500');
  await panel.getByRole('button', { name: 'หยุดรายการประจำ' }).click();

  await expect(panel).toBeHidden();
  await expect(plan).toContainText('฿12,000');
  await expect(plan.getByRole('definition')).toHaveText(['฿6,000', '฿6,000']);
  await expect(stopped.getByRole('button', { name: /ค่าฟิตเนสสมมุติ/ })).toBeVisible();
  await expect(stopped.getByRole('button', { name: /ค่าคอนโดสมมุติ/ })).toHaveCount(0);

  await stopped.getByRole('button', { name: /ค่าฟิตเนสสมมุติ/ }).click();
  await panel.getByRole('button', { name: 'กลับมาใช้ต่อ' }).click();

  await expect(panel).toBeHidden();
  await expect(plan).toContainText('฿13,500');
  await expect(stopped).toHaveCount(0);
});

test('deleting a recurring entry asks first, and only removes it after the member confirms', async ({ page }) => {
  await addRecurringEntry(page, { title: 'ค่าคอนโดสมมุติ', amount: '12000' });
  await addRecurringEntry(page, { title: 'ค่าฟิตเนสสมมุติ', amount: '1500' });
  await page.goto('/budgets/fixed-costs');
  const plan = page.getByRole('region', { name: 'บ้านต้องจ่ายรอบบัญชีละ' });

  await page.getByRole('button', { name: /ค่าฟิตเนสสมมุติ/ }).click();
  const panel = page.getByRole('dialog', { name: 'แก้ไขรายการประจำ' });
  await panel.getByRole('button', { name: 'ลบรายการประจำ' }).click();
  const confirm = panel.getByRole('group', { name: 'ยืนยันการลบ' });
  await expect(confirm).toContainText('ลบรายการประจำนี้ถาวร กู้คืนไม่ได้');
  await confirm.getByRole('button', { name: 'ยกเลิก' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(plan).toContainText('฿13,500');

  await panel.getByRole('button', { name: 'ลบรายการประจำ' }).click();
  await confirm.getByRole('button', { name: 'ยืนยันลบ' }).click();

  await expect(panel).toBeHidden();
  await expect(plan).toContainText('฿12,000');
  await expect(page.getByRole('button', { name: /ค่าฟิตเนสสมมุติ/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /ค่าคอนโดสมมุติ/ })).toBeVisible();
});
