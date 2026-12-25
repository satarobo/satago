import { expect, test } from '@playwright/test';
import { loginAs } from './helpers';

for (const [width, email] of [[1280, 'qua-1280@example.test'], [390, 'qua-390@example.test']] as const) {
  test(`quà tặng ở ${width}px: pop-up trong bài, tải được, khách hiện trong CRM`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/kien-thuc');
    await page.goto((await page.locator('main a[href^="/kien-thuc/"]').first().getAttribute('href'))!);
    await page.mouse.wheel(0, 40000);
    const popup = page.getByRole('dialog', { name: 'Quà tặng' });
    await expect(popup).toBeVisible();
    await popup.getByLabel('Họ và tên').fill(`Khách Quà ${width}`);
    await popup.getByRole('textbox', { name: 'Email' }).fill(email);
    await popup.getByLabel(/Tôi đồng ý/).check();
    await popup.getByRole('button', { name: 'Nhận quà tặng' }).click();
    const link = popup.getByRole('link', { name: 'Tải cẩm nang (PDF)' });
    await expect(link).toBeVisible();
    expect((await page.request.get((await link.getAttribute('href'))!)).headers()['content-type']).toContain('pdf');
    await loginAs(page, 'crm-manager');
    await page.goto('/admin/crm');
    await expect(page.getByText(`Khách Quà ${width}`)).toBeVisible();
  });
}
