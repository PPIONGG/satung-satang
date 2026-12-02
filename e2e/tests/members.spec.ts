import { expect, type Page, test } from '@playwright/test';
import { freshHousehold, MEMBER_1, MEMBER_2 } from '../support/household';

const SQUARE = /rounded-\[3px\]/;
const CIRCLE = /rounded-full/;

async function logIn(page: Page, account: { username: string; password: string }) {
  const reply = await page.request.post('/api/auth/login', { data: { username: account.username, password: account.password } });
  expect(reply.ok()).toBe(true);
}

test.beforeEach(async () => {
  await freshHousehold();
});

for (const { viewer, other } of [
  { viewer: MEMBER_1, other: MEMBER_2 },
  { viewer: MEMBER_2, other: MEMBER_1 },
]) {
  test(`${viewer.displayName} sees themselves first, and each member keeps their own mark`, async ({ page }) => {
    await logIn(page, viewer);

    await page.goto('/food-budget');
    const cards = page.getByRole('region', { name: /^งบค่ากินของ/ });
    await expect(cards.nth(0)).toHaveAccessibleName(`งบค่ากินของ${viewer.displayName}`);
    await expect(cards.nth(1)).toHaveAccessibleName(`งบค่ากินของ${other.displayName}`);
    const mark = (name: string) => page.getByRole('region', { name: `งบค่ากินของ${name}` }).locator('h2 span[aria-hidden="true"]');
    await expect(mark(MEMBER_1.displayName)).toHaveClass(SQUARE);
    await expect(mark(MEMBER_2.displayName)).toHaveClass(CIRCLE);

    await page.goto('/');
    const todayCards = page.getByRole('link', { name: /^ค่ากินวันนี้ของ/ });
    await expect(todayCards.nth(0)).toHaveAccessibleName(`ค่ากินวันนี้ของ${viewer.displayName} ดูงบค่ากิน`);
    await expect(todayCards.nth(1)).toHaveAccessibleName(`ค่ากินวันนี้ของ${other.displayName} ดูงบค่ากิน`);
    const byMember = page.locator('section', { has: page.getByRole('heading', { name: 'รายจ่ายรายคน' }) }).locator('dt');
    await expect(byMember).toHaveText([viewer.displayName, other.displayName]);
  });
}
