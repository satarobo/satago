import { expect, test } from '@playwright/test';
import { loginAs } from './helpers';

test('trang chủ → danh mục: giữ đúng bộ lọc; quay lại, xoá lọc và không có kết quả', async ({ page }) => {
  await page.goto('/');
  const form = page.getByTestId('home-search');
  await form.getByLabel('Khối lớp').selectOption('1-3');
  await form.getByLabel('Chủ đề').selectOption('nature');
  await form.getByRole('button', { name: 'Tìm chương trình' }).click();
  await expect(page).toHaveURL(/grade=1-3&theme=nature/);
  await expect(page.getByTestId('result-count')).toHaveText('1 chương trình');
  await page.getByRole('link', { name: /Nông trại xanh/ }).click();
  await expect(page.locator('h1')).toHaveText('Nông trại xanh');
  await page.goBack();
  await expect(page).toHaveURL(/grade=1-3&theme=nature/);
  await page.getByRole('link', { name: 'Xoá bộ lọc' }).first().click();
  await expect(page.getByTestId('result-count')).not.toHaveText('1 chương trình');
  await page.goto('/chuong-trinh?q=khong-ton-tai-xyz');
  await expect(page.getByTestId('result-count')).toHaveText('0 chương trình');
  await expect(page.getByText('Chưa có chương trình phù hợp')).toBeVisible();
});

test('nhà trường và phụ huynh khác nhau; dữ liệu ngoài danh sách và thiếu đồng ý bị từ chối', async ({ page }) => {
  await page.goto('/nha-truong');
  const school = await page.locator('h1').innerText();
  await expect(page.getByRole('link', { name: /Bảo tàng và di sản/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Nông trại xanh/ })).toHaveCount(0);
  await page.goto('/phu-huynh');
  await expect(page.getByRole('link', { name: /Nông trại xanh/ })).toBeVisible();
  expect(await page.locator('h1').innerText()).not.toBe(school);
  const post = (data: object, key: string) => page.request.post('/api/v1/leads', { data, headers: { 'idempotency-key': key } });
  const base = { role: 'parent', name: 'Người Thử', email: 'a@example.test', need: 'Cần tư vấn', consent: true, policyVersion: 'ban-nhap' };
  expect((await post({ ...base, role: 'hacker' }, 'nghiem-thu-0001')).status()).toBe(422);
  expect((await post({ ...base, consent: false }, 'nghiem-thu-0002')).status()).toBe(422);
});

test('chi tiết chương trình → biểu mẫu: CRM ghi đúng chương trình và nguồn chiến dịch', async ({ page }) => {
  await page.goto('/tu-van?program=nong-trai-xanh&utm_source=SG01');
  await page.getByLabel('Bạn là *').selectOption('school');
  await page.getByLabel('Họ và tên *').fill('Khách Chiến Dịch');
  await page.getByLabel('Số điện thoại').fill('0900000000');
  await page.getByLabel('Nhu cầu của bạn *').fill('Hỏi về chương trình');
  await page.getByLabel(/Tôi đồng ý/).check();
  await page.getByRole('button', { name: 'Gửi yêu cầu tư vấn' }).click();
  const ref = (await page.getByTestId('lead-ref').textContent())!;
  await loginAs(page, 'crm-manager');
  await page.goto('/admin/crm');
  await page.getByRole('link', { name: ref }).click();
  await expect(page.getByText('nong-trai-xanh')).toBeVisible();
  await expect(page.getByText(/SG01 \/tu-van/).first()).toBeVisible();
});

test('bản nháp bài viết trả 404 và API công khai không lộ', async ({ page }) => {
  await loginAs(page, 'content-editor');
  await page.goto('/admin/content/new?kind=article');
  await page.getByLabel(/^Tiêu đề/).first().fill('Bài nháp bí mật');
  await page.getByRole('button', { name: 'Tạo bản nháp' }).click();
  await expect(page).toHaveURL(/\/admin\/content\/[0-9a-f-]{36}$/);
  expect((await page.request.get('/kien-thuc/bai-nhap-bi-mat')).status()).toBe(404);
  expect(await (await page.request.get('/api/v1/articles?limit=50')).text()).not.toContain('bi-mat');
});

test('quyền riêng tư trên màn hình: chỉ phụ trách dữ liệu xuất và sửa được', async ({ page }) => {
  await loginAs(page, 'data-steward');
  await page.goto('/admin/crm');
  await page.locator('tbody a').first().click();
  const href = (await page.getByRole('link', { name: /Xuất dữ liệu/ }).getAttribute('href'))!;
  expect((await page.request.get(href)).status()).toBe(200);
  await page.getByLabel('Họ tên mới').fill('Tên Đã Sửa');
  await page.getByRole('button', { name: 'Chỉnh sửa theo yêu cầu' }).click();
  await expect(page.locator('h1')).toContainText('Tên Đã Sửa');
  await loginAs(page, 'crm-manager');
  expect((await page.request.get(href)).status()).toBe(403);
});

test('trang đích sửa trong CMS và xem trước được', async ({ page }) => {
  await loginAs(page, 'owner');
  await page.goto('/admin/content');
  await page.getByRole('link', { name: 'Trang đích', exact: true }).click();
  await page.getByRole('link', { name: /Cùng con khám phá thế giới thực/ }).click();
  await expect(page.getByLabel(/Điều SataGo tập trung/)).toHaveValue(/Con học được gì/);
  await page.getByRole('link', { name: /Xem trước/ }).first().click();
  await expect(page.getByText('nong-trai-xanh')).toBeVisible();
});
