import { expect, type Page } from '@playwright/test';

export async function logInThroughTheForm(page: Page, account: { username: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('ชื่อผู้ใช้').fill(account.username);
  await page.getByLabel('รหัสผ่าน').fill(account.password);
  await page.getByRole('button', { name: 'เข้าระบบ' }).click();
  await expect(page).toHaveURL('/');
}

export async function openTab(page: Page, label: string, path: string) {
  await page.getByRole('navigation', { name: 'เมนูหลัก' }).getByRole('link', { name: label, exact: true }).click();
  await expect(page).toHaveURL(path);
}
