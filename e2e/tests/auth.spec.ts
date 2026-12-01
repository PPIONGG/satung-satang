import { expect, test } from '@playwright/test';
import { expireAllSessions, freshHousehold, MEMBER_1 } from '../support/household';
import { logInThroughTheForm } from '../support/session';

test.beforeEach(async () => {
  await freshHousehold();
});

test('a member signs in with a fictional account and lands on the dashboard', async ({ page }) => {
  await logInThroughTheForm(page, MEMBER_1);

  await expect(page.getByRole('heading', { name: 'หน้าหลัก' })).toBeVisible();
});

test('a visitor without a session is sent to the login page', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveURL('/login');
});

test('a member who logged out is sent to the login page', async ({ page }) => {
  await logInThroughTheForm(page, MEMBER_1);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'ออกจากระบบ' }).click();
  await expect(page).toHaveURL('/login');

  await page.goto('/');

  await expect(page).toHaveURL('/login');
});

test('a member whose session has expired is sent to the login page', async ({ page }) => {
  await logInThroughTheForm(page, MEMBER_1);
  await expireAllSessions();

  await page.goto('/');

  await expect(page).toHaveURL('/login');
});

test('there is no sign-up page', async ({ page }) => {
  const response = await page.goto('/register');

  expect(response?.status()).toBe(404);
});
