import { expect, test } from '@playwright/test';
import { freshHousehold, MEMBER_1 } from '../support/household';
import { horizontalOverflow, lowContrastText } from '../support/page-checks';

const SCREENS = ['/', '/entries', '/food-budget', '/year', '/settings', '/entries/new', '/settings/categories', '/settings/password'];
const MAIN_MENU_SCREENS = ['/', '/entries', '/food-budget', '/year', '/settings'];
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
});

for (const { width, menu } of WIDTHS) {
  test(`at ${width}px no screen scrolls sideways and only the ${menu} menu shows`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const screen of SCREENS) {
      await page.goto(screen);
      expect(await horizontalOverflow(page), `${screen} at ${width}px`).toBe(0);
    }

    await page.goto('/');
    await page.getByRole('button', { name: 'บันทึกรายการใหม่' }).click();
    await expect(page.getByRole('dialog', { name: 'บันทึกรายการ' }).getByLabel('จำนวนเงิน')).toBeVisible();
    expect(await horizontalOverflow(page), `record panel at ${width}px`).toBe(0);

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
  test(`text on every screen meets WCAG AA contrast in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const screen of SCREENS) {
      await page.goto(screen);
      expect(await lowContrastText(page), `${screen} in ${colorScheme} mode`).toEqual([]);
    }

    await page.goto('/');
    await page.getByRole('button', { name: 'บันทึกรายการใหม่' }).click();
    const panel = page.getByRole('dialog', { name: 'บันทึกรายการ' });
    await panel.getByRole('button', { name: 'อาหารและเครื่องดื่ม' }).click();
    await panel.getByRole('button', { name: 'หารครึ่ง' }).click();
    expect(await lowContrastText(page), `record panel in ${colorScheme} mode`).toEqual([]);
  });
}

test('the amount over a clipped first-day bar stays inside the daily chart instead of covering the y axis', async ({ page }) => {
  const household = await freshHousehold();
  const login = await page.request.post('/api/auth/login', {
    data: { username: MEMBER_1.username, password: MEMBER_1.password },
  });
  expect(login.ok()).toBe(true);
  const fiveDaysAgoInThailand = new Date(Date.now() + 7 * 60 * 60 * 1000 - 5 * 24 * 60 * 60 * 1000);
  const startDay = Math.min(fiveDaysAgoInThailand.getUTCDate(), 28);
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
