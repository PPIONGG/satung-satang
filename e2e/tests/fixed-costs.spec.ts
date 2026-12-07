import { expect, type Page, test } from '@playwright/test';
import { freshHousehold, MEMBER_1, MEMBER_2 } from '../support/household';

let housingId: string;

async function addRecurringEntry(page: Page, fields: { title: string; amount: string; frequency?: string; dueDay?: number; dueMonth?: number }) {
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

test('adding a yearly recurring entry shows what it costs each cycle, with the year and the due date beside it', async ({ page }) => {
  await page.goto('/budgets/fixed-costs');
  const plan = page.getByRole('region', { name: 'บ้านต้องจ่ายรอบบัญชีละ' });

  await page.getByRole('button', { name: 'เพิ่มรายการประจำ' }).click();
  const panel = page.getByRole('dialog', { name: 'เพิ่มรายการประจำ' });
  await expect(panel.getByRole('button', { name: 'ทุกรอบบัญชี' })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByLabel('เดือนที่ครบกำหนด')).toHaveCount(0);
  await panel.getByRole('button', { name: 'รายปี' }).click();
  await panel.getByLabel('จำนวนเงินทั้งปี').fill('1790.01');
  await panel.getByRole('button', { name: 'ที่พักสมมุติ' }).click();
  await panel.getByLabel('ชื่อรายการประจำ').fill('ค่าสมาชิกสมมุติ');
  await panel.getByRole('button', { name: 'หารครึ่ง' }).click();
  await panel.getByLabel('วันที่ครบกำหนด').fill('40');
  await expect(panel.getByRole('button', { name: 'บันทึก', exact: true })).toBeDisabled();
  await expect(panel).toContainText('วันครบกำหนดต้องเป็นวันที่ 1 ถึง 31');
  await panel.getByLabel('วันที่ครบกำหนด').fill('5');
  await panel.getByLabel('เดือนที่ครบกำหนด').selectOption({ label: 'มี.ค.' });
  await panel.getByRole('button', { name: 'บันทึก', exact: true }).click();

  await expect(panel).toBeHidden();
  await expect(plan).toContainText('฿149.16');
  await expect(plan.getByRole('definition')).toHaveText(['฿74.58', '฿74.58']);
  const row = page.getByRole('button', { name: /ค่าสมาชิกสมมุติ/ });
  await expect(row).toHaveAccessibleName(
    `แก้ไข ค่าสมาชิกสมมุติ ฿149.16, ที่พักสมมุติ, หารครึ่ง, รายปี ฿1,790.01, ครบกำหนด 5 มี.ค., ${MEMBER_1.displayName} ฿74.58, ${MEMBER_2.displayName} ฿74.58`,
  );
  await expect(row).toContainText('รายปี ฿1,790.01 · ครบกำหนด 5 มี.ค.');

  await row.click();
  const editPanel = page.getByRole('dialog', { name: 'แก้ไขรายการประจำ' });
  await expect(editPanel.getByRole('button', { name: 'รายปี' })).toHaveAttribute('aria-pressed', 'true');
  await expect(editPanel.getByLabel('จำนวนเงินทั้งปี')).toHaveValue('1790.01');
  await expect(editPanel.getByLabel('วันที่ครบกำหนด')).toHaveValue('5');
  await expect(editPanel.getByLabel('เดือนที่ครบกำหนด')).toHaveValue('3');
});

test('recurring entries are listed by due day, with those that have none after them', async ({ page }) => {
  await addRecurringEntry(page, { title: 'ไม่มีวันครบกำหนดสมมุติ', amount: '100' });
  await addRecurringEntry(page, { title: 'ครบวันที่ 25 สมมุติ', amount: '100', dueDay: 25 });
  await addRecurringEntry(page, { title: 'รายปีมีนาสมมุติ', amount: '1200', frequency: 'YEARLY', dueDay: 1, dueMonth: 3 });
  await addRecurringEntry(page, { title: 'ครบวันที่ 5 สมมุติ', amount: '100', dueDay: 5 });
  await page.goto('/budgets/fixed-costs');

  const rows = page.getByRole('region', { name: 'รายการประจำ' }).getByRole('listitem');
  await expect(rows).toContainText(['ครบวันที่ 5 สมมุติ', 'ครบวันที่ 25 สมมุติ', 'รายปีมีนาสมมุติ', 'ไม่มีวันครบกำหนดสมมุติ']);
  await expect(rows.nth(0)).toContainText('ครบกำหนดวันที่ 5');
  await expect(rows.nth(2)).toContainText('฿100');
});

test('setting a budget for a category that has a recurring entry makes the total count the budget instead', async ({ page }) => {
  await addRecurringEntry(page, { title: 'ค่าคอนโดสมมุติ', amount: '12000' });
  await page.goto('/budgets/fixed-costs');
  const plan = page.getByRole('region', { name: 'บ้านต้องจ่ายรอบบัญชีละ' });
  const budgets = page.getByRole('region', { name: 'งบที่ตั้งไว้' });
  const recurringEntries = page.getByRole('region', { name: 'รายการประจำ', exact: true });
  await expect(plan).toContainText('฿12,000');
  await expect(budgets).toContainText('ยังไม่ได้ตั้งงบในรอบบัญชีนี้');
  await expect(recurringEntries.getByRole('button', { name: /ค่าคอนโดสมมุติ/ })).toBeVisible();

  const budgetSet = await page.request.put(`/api/budgets/${housingId}`, { data: { scope: 'HOUSEHOLD', amount: '10000.01' } });
  expect(budgetSet.ok()).toBe(true);
  await page.reload();

  await expect(plan).toContainText('฿10,000.01');
  await expect(plan.getByRole('definition')).toHaveText(['฿5,000.01', '฿5,000']);
  await expect(budgets.getByRole('heading', { level: 3 })).toHaveText(['ที่พักสมมุติ']);
  await expect(budgets).toContainText('งบรวมของบ้าน');
  await expect(budgets).toContainText('รายการประจำรวมกันเกินงบ ฿1,999.99');
  await expect(budgets.getByRole('list', { name: 'รายการประจำในงบที่พักสมมุติ' }).getByRole('button', { name: /ค่าคอนโดสมมุติ/ })).toBeVisible();
  await expect(recurringEntries.getByRole('button', { name: /ค่าคอนโดสมมุติ/ })).toHaveCount(0);
  await expect(recurringEntries).toContainText('รายการประจำทุกรายการอยู่ในหมวดที่มีงบ');

  await budgets.getByRole('button', { name: /ค่าคอนโดสมมุติ/ }).click();
  await expect(page.getByRole('dialog', { name: 'แก้ไขรายการประจำ' }).getByLabel('จำนวนเงินต่อรอบบัญชี')).toHaveValue('12000');
});

test('adding a recurring income shows that member’s planned leftover, and nobody else’s', async ({ page }) => {
  const salary = await page.request.post('/api/categories', { data: { kind: 'INCOME', name: 'เงินเดือนสมมุติ' } });
  expect(salary.ok()).toBe(true);
  await addRecurringEntry(page, { title: 'ค่าคอนโดสมมุติ', amount: '12000' });
  await page.goto('/budgets/fixed-costs');
  const leftovers = page.getByRole('region', { name: 'เหลือตามแผนของแต่ละคน' });
  await expect(leftovers.getByRole('listitem')).toHaveCount(2);
  await expect(leftovers.getByRole('listitem').first()).toContainText('ยังไม่มีรายรับประจำ');
  const incomes = page.getByRole('region', { name: 'รายรับประจำ' });
  await expect(incomes).toContainText('ยังไม่มีรายรับประจำ');

  await page.getByRole('button', { name: 'เพิ่มรายการประจำ' }).click();
  const panel = page.getByRole('dialog', { name: 'เพิ่มรายการประจำ' });
  await expect(panel.getByRole('button', { name: 'รายจ่าย', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await panel.getByRole('button', { name: 'รายรับ', exact: true }).click();
  await expect(panel.getByRole('button', { name: 'หารครึ่ง' })).toHaveCount(0);
  await panel.getByLabel('จำนวนเงินต่อรอบบัญชี').fill('30000');
  await panel.getByRole('button', { name: 'เงินเดือนสมมุติ' }).click();
  await panel.getByLabel('ชื่อรายการประจำ').fill('เงินเดือนของฉันสมมุติ');
  await expect(panel.getByRole('button', { name: MEMBER_1.displayName })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel).not.toContainText('คงเหลือ');
  await panel.getByRole('button', { name: 'บันทึก', exact: true }).click();

  await expect(panel).toBeHidden();
  const mine = leftovers.getByRole('listitem').filter({ hasText: MEMBER_1.displayName });
  await expect(mine).toContainText('เหลือตามแผน');
  await expect(mine).toContainText('฿24,000');
  await expect(mine).toContainText('รายรับประจำ ฿30,000 หักค่าใช้จ่ายคงที่ ฿6,000');
  await expect(leftovers.getByRole('listitem').filter({ hasText: MEMBER_2.displayName })).toContainText('ยังไม่มีรายรับประจำ');
  await expect(incomes.getByRole('button', { name: /เงินเดือนของฉันสมมุติ/ })).toHaveAccessibleName(
    `แก้ไข เงินเดือนของฉันสมมุติ ฿30,000, เงินเดือนสมมุติ, ของ${MEMBER_1.displayName}`,
  );
  await expect(page.getByRole('region', { name: 'บ้านต้องจ่ายรอบบัญชีละ' })).toContainText('฿12,000');
  await expect(page.getByRole('region', { name: 'รายการประจำ' })).not.toContainText('เงินเดือนของฉันสมมุติ');
  await expect(page.getByRole('main')).not.toContainText('คงเหลือ');
});

test('a planned leftover below zero says that the fixed costs go over the recurring income, and stopping the recurring income takes the planned leftover away', async ({ page }) => {
  const salary = await page.request.post('/api/categories', { data: { kind: 'INCOME', name: 'เงินเดือนสมมุติ' } });
  const salaryId = (await salary.json()).category.id;
  const me = (await (await page.request.get('/api/auth/me')).json()).member.id;
  await addRecurringEntry(page, { title: 'ค่าคอนโดสมมุติ', amount: '12000' });
  const income = await page.request.post('/api/recurring-entries', { data: { type: 'INCOME', title: 'งานเสริมสมมุติ', amount: '4000', categoryId: salaryId, ownerId: me } });
  expect(income.ok()).toBe(true);

  await page.goto('/budgets/fixed-costs');
  const mine = page.getByRole('region', { name: 'เหลือตามแผนของแต่ละคน' }).getByRole('listitem').filter({ hasText: MEMBER_1.displayName });
  await expect(mine).toContainText('ค่าใช้จ่ายคงที่เกินรายรับประจำ');
  await expect(mine).toContainText('฿2,000');

  const incomes = page.getByRole('region', { name: 'รายรับประจำ' });
  await incomes.getByRole('button', { name: /งานเสริมสมมุติ/ }).click();
  const panel = page.getByRole('dialog', { name: 'แก้ไขรายการประจำ' });
  await expect(panel.getByRole('button', { name: 'รายรับ', exact: true })).toHaveCount(0);
  await expect(panel.getByLabel('ชื่อรายการประจำ')).toHaveValue('งานเสริมสมมุติ');
  await panel.getByRole('button', { name: 'หยุดรายการประจำ' }).click();

  await expect(panel).toBeHidden();
  await expect(mine).toContainText('ยังไม่มีรายรับประจำที่ใช้อยู่');
  await expect(incomes.getByRole('region', { name: 'หยุดแล้ว ไม่ถูกนับในรายรับประจำ' })).toContainText('งานเสริมสมมุติ');
});
