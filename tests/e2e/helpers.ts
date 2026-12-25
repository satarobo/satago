import { expect, type Page } from '@playwright/test';

export async function loginAs(page: Page, account: string) {
  await page.context().clearCookies();
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(`${account}@satago.local`);
  await page.getByLabel('Mật khẩu').fill('Kiem-thu-e2e-123');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
}
