import { expect, type Locator, type Page, test } from '@playwright/test';
import { freshHousehold, MEMBER_1 } from '../support/household';
import { horizontalOverflow, lowContrastText } from '../support/page-checks';
import { cycleStartDayAtLeastDaysAgo } from '../support/thai-calendar';

interface Screen {
  path: string;
  showsWhenFilled: (page: Page) => Locator;
}

const SCREENS: Screen[] = [
  { path: '/', showsWhenFilled: (page) => page.getByRole('link', { name: /ค่ารถสมมุติ/ }).first() },
  { path: '/entries', showsWhenFilled: (page) => page.getByText('ค่ารถสมมุติ').first() },
  { path: '/budgets', showsWhenFilled: (page) => page.getByRole('region', { name: 'งบของรอบ' }) },
  { path: '/budgets/fixed-costs', showsWhenFilled: (page) => page.getByRole('region', { name: 'หยุดแล้ว ไม่ถูกนับในค่าใช้จ่ายคงที่' }) },
  { path: '/year', showsWhenFilled: (page) => page.getByRole('figure', { name: 'รายรับคู่รายจ่ายของแต่ละรอบบัญชี' }) },
  { path: '/settings', showsWhenFilled: (page) => page.getByRole('heading', { level: 1 }) },
  { path: '/entries/new', showsWhenFilled: (page) => page.getByLabel('จำนวนเงิน') },
  { path: '/settings/categories', showsWhenFilled: (page) => page.getByText('เดินทางสมมุติ').first() },
  { path: '/settings/password', showsWhenFilled: (page) => page.getByRole('heading', { level: 1 }) },
];

async function openFilled(page: Page, screen: Screen) {
  await page.goto(screen.path);
  await expect(screen.showsWhenFilled(page), `${screen.path} shows its content, not an empty state`).toBeVisible();
}
const MAIN_MENU_SCREENS = ['/', '/entries', '/budgets', '/year', '/settings'];
const WIDTHS = [
  { width: 390, menu: 'bottom' },
  { width: 768, menu: 'top' },
  { width: 1440, menu: 'top' },
] as const;

test.beforeEach(async ({ page }) => {
  const household = await freshHousehold();
  const login = await page.request.post('/api/auth/login', {
    data: { username: MEMBER_1.username, password: MEMBER_1.password },
  });
  expect(login.ok()).toBe(true);
  const entry = await page.request.post('/api/entries', {
    data: {
      amount: '1250.50',
      categoryId: household.foodCategoryId,
      mealKind: 'MAIN_MEAL',
      title: 'ข้าวเย็นสมมุติชื่อยาวพอให้ตัดบรรทัดบนจอเล็ก',
      splitMethod: 'HALF',
    },
  });
  expect(entry.ok()).toBe(true);
  const foodBudget = await page.request.put(`/api/food-budget/${household.member1.id}`, { data: { amount: '3000' } });
  expect(foodBudget.ok()).toBe(true);
  const travel = await page.request.post('/api/categories', { data: { kind: 'EXPENSE', name: 'เดินทางสมมุติ' } });
  const travelId: string = (await travel.json()).category.id;
  const budget = await page.request.put(`/api/budgets/${travelId}`, {
    data: { members: [{ memberId: household.member1.id, amount: '500' }, { memberId: household.member2.id, amount: '300' }] },
  });
  expect(budget.ok()).toBe(true);
  const overBudget = await page.request.post('/api/entries', {
    data: { amount: '620', categoryId: travelId, title: 'ค่ารถสมมุติ', splitMethod: 'SOLO', soloMemberId: household.member1.id },
  });
  expect(overBudget.ok()).toBe(true);
  const recurringEntry = await page.request.post('/api/recurring-entries', {
    data: {
      amount: '12345.67',
      categoryId: travelId,
      title: 'ค่าคอนโดสมมุติชื่อยาวพอให้ตัดบรรทัดบนจอเล็ก',
      splitMethod: 'HALF',
      frequency: 'YEARLY',
      dueDay: 5,
      dueMonth: 3,
    },
  });
  expect(recurringEntry.ok()).toBe(true);
  const stoppedRecurringEntry = await page.request.post('/api/recurring-entries', {
    data: { amount: '1500', categoryId: travelId, title: 'ค่าฟิตเนสสมมุติ' },
  });
  expect(stoppedRecurringEntry.ok()).toBe(true);
  const stopped = await page.request.patch(`/api/recurring-entries/${(await stoppedRecurringEntry.json()).recurringEntry.id}`, { data: { stopped: true } });
  expect(stopped.ok()).toBe(true);
  const shopping = await page.request.post('/api/categories', { data: { kind: 'EXPENSE', name: 'ช้อปปิ้งสมมุติ' } });
  const householdBudget = await page.request.put(`/api/budgets/${(await shopping.json()).category.id}`, {
    data: { scope: 'HOUSEHOLD', amount: '2000', dailyAllowanceEnabled: true },
  });
  expect(householdBudget.ok()).toBe(true);
});

for (const { width, menu } of WIDTHS) {
  test(`at ${width}px no screen scrolls sideways and only the ${menu} menu shows`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const screen of SCREENS) {
      await openFilled(page, screen);
      expect(await horizontalOverflow(page), `${screen.path} at ${width}px`).toBe(0);
    }

    await page.goto('/');
    await page.getByRole('button', { name: 'บันทึกรายการใหม่' }).click();
    await expect(page.getByRole('dialog', { name: 'บันทึกรายการ' }).getByLabel('จำนวนเงิน')).toBeVisible();
    expect(await horizontalOverflow(page), `record panel at ${width}px`).toBe(0);

    await page.goto('/budgets');
    await page.getByRole('button', { name: 'แก้งบ' }).click();
    await expect(page.getByRole('dialog', { name: `งบค่ากินของ${MEMBER_1.displayName}` }).getByRole('textbox')).toBeVisible();
    expect(await horizontalOverflow(page), `budget panel at ${width}px`).toBe(0);

    await page.goto('/budgets/fixed-costs');
    await page.getByRole('button', { name: /ค่าฟิตเนสสมมุติ/ }).click();
    const recurringEntryPanel = page.getByRole('dialog', { name: 'แก้ไขรายการประจำ' });
    await recurringEntryPanel.getByRole('button', { name: 'ลบรายการประจำ' }).click();
    await expect(recurringEntryPanel.getByRole('button', { name: 'ยืนยันลบ' })).toBeVisible();
    expect(await horizontalOverflow(page), `recurring entry panel at ${width}px`).toBe(0);

    for (const screen of MAIN_MENU_SCREENS) {
      await page.goto(screen);
      const menus = page.getByRole('navigation', { name: 'เมนูหลัก' });
      await expect(menus).toHaveCount(1);
      await expect(menus.locator(menu === 'top' ? 'xpath=ancestor::header' : 'xpath=self::nav[not(ancestor::header)]')).toHaveCount(1);
      await expect(menus.locator('[aria-current="page"]')).toHaveCount(1);
    }
  });
}

for (const { width } of WIDTHS) {
  test(`at ${width}px each cycle sits in the same column in both year charts`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/year');
    const columnsOf = (name: string) =>
      page
        .getByRole('figure', { name })
        .getByRole('button')
        .evaluateAll((buttons) => buttons.map((button) => {
          const box = button.getBoundingClientRect();
          return [Math.round(box.left), Math.round(box.width)];
        }));

    const incomeAndExpense = await columnsOf('รายรับคู่รายจ่ายของแต่ละรอบบัญชี');
    const savingsRate = await columnsOf('อัตราการออมของแต่ละรอบบัญชี');

    expect(incomeAndExpense).toHaveLength(12);
    expect(savingsRate).toEqual(incomeAndExpense);
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`at 375px the budgets screen with a food budget does not scroll sideways in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/budgets');
    await expect(page.getByRole('region', { name: 'งบของรอบ' })).toBeVisible();
    await page.getByRole('button', { name: /^ดูรายวัน/ }).click();

    expect(await horizontalOverflow(page)).toBe(0);
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`text on every screen meets WCAG AA contrast in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const screen of SCREENS) {
      await openFilled(page, screen);
      expect(await lowContrastText(page), `${screen.path} in ${colorScheme} mode`).toEqual([]);
    }

    await page.goto('/');
    await page.getByRole('button', { name: 'บันทึกรายการใหม่' }).click();
    const panel = page.getByRole('dialog', { name: 'บันทึกรายการ' });
    await panel.getByRole('button', { name: 'อาหารและเครื่องดื่ม' }).click();
    await panel.getByRole('button', { name: 'หารครึ่ง' }).click();
    expect(await lowContrastText(page), `record panel in ${colorScheme} mode`).toEqual([]);

    await page.goto('/budgets');
    await page.getByRole('button', { name: 'แก้งบ' }).click();
    await expect(page.getByRole('dialog', { name: `งบค่ากินของ${MEMBER_1.displayName}` })).toBeVisible();
    expect(await lowContrastText(page), `budget panel in ${colorScheme} mode`).toEqual([]);
  });
}

test('the amount over a clipped first-day bar stays inside the daily chart instead of covering the y axis', async ({ page }) => {
  const household = await freshHousehold();
  const login = await page.request.post('/api/auth/login', {
    data: { username: MEMBER_1.username, password: MEMBER_1.password },
  });
  expect(login.ok()).toBe(true);
  const startDay = cycleStartDayAtLeastDaysAgo(5);
  const settings = await page.request.put('/api/settings/cycle-start-day', { data: { cycleStartDay: startDay } });
  expect(settings.ok()).toBe(true);
  const summary = await page.request.get('/api/cycle-summary');
  const firstDay: string = (await summary.json()).dailyExpenses[0].date;
  for (const [date, amount] of [
    [firstDay, '90000'],
    [undefined, '120'],
  ] as const) {
    const entry = await page.request.post('/api/entries', {
      data: { date, amount, categoryId: household.foodCategoryId, mealKind: 'MAIN_MEAL', title: 'ค่ากินสมมุติ', splitMethod: 'HALF' },
    });
    expect(entry.ok()).toBe(true);
  }

  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  const chart = page.locator('section', { has: page.getByRole('heading', { name: 'รายจ่ายรายวัน' }) });
  const firstColumn = await chart.getByRole('button').first().boundingBox();
  const label = await chart.getByText('฿90,000', { exact: true }).boundingBox();

  expect(firstColumn).not.toBeNull();
  expect(label).not.toBeNull();
  expect(label!.x).toBeGreaterThanOrEqual(firstColumn!.x);
});
