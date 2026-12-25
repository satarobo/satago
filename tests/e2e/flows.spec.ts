import { expect, test } from '@playwright/test';
import { loginAs } from './helpers';

test.describe.configure({ mode: 'serial' });
let leadRef = '';

test('biểu mẫu tư vấn: báo lỗi, giữ dữ liệu, gửi được và hiện trong CRM', async ({ page }) => {
  await page.goto('/tu-van');
  await page.getByRole('button', { name: 'Gửi yêu cầu tư vấn' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await page.getByLabel('Bạn là *').selectOption('parent');
  await page.getByLabel('Họ và tên *').fill('Khách Kiểm Thử');
  await page.getByLabel('Email').fill('khach@example.test');
  await page.getByLabel('Nhu cầu của bạn *').fill('<script>window.hack=1</script> Cần tư vấn');
  await page.getByRole('button', { name: 'Gửi yêu cầu tư vấn' }).click();
  await expect(page.getByLabel('Họ và tên *')).toHaveValue('Khách Kiểm Thử');
  await page.getByLabel(/Tôi đồng ý/).check();
  await page.getByRole('button', { name: 'Gửi yêu cầu tư vấn' }).click();
  leadRef = (await page.getByTestId('lead-ref').textContent())!;
  expect(leadRef).toBeTruthy();
});

test('CRM: phân công, tư vấn viên khác không mở được, mã độc hiển thị như chữ', async ({ page }) => {
  await loginAs(page, 'crm-manager');
  await page.goto('/admin/crm');
  await page.getByRole('link', { name: leadRef }).click();
  await expect(page.getByText('<script>window.hack=1</script>', { exact: false })).toBeVisible();
  expect(await page.evaluate(() => (window as any).hack)).toBeUndefined();
  const url = page.url();
  await page.getByLabel('Tư vấn viên').selectOption({ label: 'Tư vấn viên' });
  await page.getByRole('button', { name: 'Giao' }).click();
  await expect(page.getByRole('status')).toContainText('Đã lưu');
  await page.getByLabel(/^Trạng thái/).selectOption('CLOSED_LOST');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByText(/lý do/i).last()).toBeVisible();
  await loginAs(page, 'sales');
  await page.goto(url);
  await expect(page.getByRole('heading', { name: new RegExp(leadRef) })).toBeVisible();
  await loginAs(page, 'sales2');
  await page.goto(url);
  await expect(page.getByText('không có quyền')).toBeVisible();
  await expect(page.getByText('khach@example.test')).toHaveCount(0);
});

test('sản phẩm: tạo → duyệt → xuất bản → công khai; sửa sau đó chưa lộ ra ngoài', async ({ page }) => {
  await loginAs(page, 'product-editor');
  await page.goto('/admin/catalog/new?kind=program');
  await page.getByLabel(/^Tên|^Tiêu đề/).first().fill('Chương trình kiểm thử trình duyệt');
  await page.getByRole('button', { name: 'Tạo bản nháp' }).click();
  await expect(page).toHaveURL(/\/admin\/catalog\/[0-9a-f-]{36}$/);
  const url = page.url();
  expect((await page.request.get('/chuong-trinh/chuong-trinh-kiem-thu-trinh-duyet')).status()).toBe(404);
  // Thiếu trường bắt buộc thì không chuyển duyệt được; điền đủ rồi gửi.
  await page.getByLabel(/^Slug danh mục/).fill('ngoai-khoa-hoc-duong');
  await page.getByLabel(/^Tóm tắt/).fill('Tóm tắt kiểm thử.');
  await page.getByLabel(/^Tổng quan/).fill('Nội dung tổng quan kiểm thử.');
  await page.getByRole('button', { name: 'Lưu phiên bản mới' }).click();
  await expect(page.getByRole('status').last()).toContainText('Đã lưu phiên bản 2');
  await page.getByRole('button', { name: /Chuyển sang/ }).click();
  await expect(page.getByText(/Phiên bản 2: (Chờ|Đang)/)).toBeVisible();
  await loginAs(page, 'reviewer'); await page.goto(url);
  await page.getByRole('button', { name: /Chuyển sang/ }).click();
  await expect(page.getByText('Phiên bản 2: Đã duyệt')).toBeVisible();
  await loginAs(page, 'publisher'); await page.goto(url);
  await page.getByRole('button', { name: 'Xuất bản ngay' }).click();
  await expect(page.getByText('Đang công khai: v2')).toBeVisible();
  await page.goto('/chuong-trinh/chuong-trinh-kiem-thu-trinh-duyet');
  await expect(page.locator('h1')).toHaveText('Chương trình kiểm thử trình duyệt');
  await loginAs(page, 'product-editor'); await page.goto(url);
  await page.getByLabel(/^Tên|^Tiêu đề/).first().fill('Tên mới chưa duyệt');
  await page.getByRole('button', { name: 'Lưu phiên bản mới' }).click();
  await expect(page.getByRole('status').last()).toContainText('phiên bản 3');
  await page.goto('/chuong-trinh/chuong-trinh-kiem-thu-trinh-duyet');
  await expect(page.locator('h1')).toHaveText('Chương trình kiểm thử trình duyệt');
  await page.goto('/chuong-trinh?q=trình+duyệt');
  await expect(page.getByRole('link', { name: /Chương trình kiểm thử trình duyệt/ })).toBeVisible();
});

test('agent: không có nhà cung cấp thì bị chặn; chế độ kiểm thử chạy qua hàng đợi và chờ người duyệt', async ({ page }) => {
  await loginAs(page, 'owner');
  const giveWork = async () => {
    await page.goto('/admin/agents');
    const card = page.getByTestId('agent-A01');
    await card.getByText('Giao việc').click();
    await card.getByLabel('Chủ đề').fill('ngoại khóa tiểu học');
    await card.getByRole('button', { name: 'Đưa vào hàng đợi' }).click();
    await expect(card.getByRole('status')).toContainText('hàng đợi');
  };
  const waitFor = (text: string) => expect.poll(async () => { await page.goto('/admin/agents?tab=tasks'); return page.locator('tbody tr').first().innerText(); }, { timeout: 30000 }).toContain(text);
  await giveWork();
  await waitFor('blocked');
  await page.goto('/admin/settings');
  await page.getByLabel('Chế độ').selectOption('test');
  await page.getByRole('button', { name: 'Lưu' }).first().click();
  await expect(page.getByRole('status')).toContainText('Đã đổi');
  await page.goto('/admin/agents?tab=tasks');
  await page.getByRole('button', { name: 'Chạy lại' }).first().click();
  await waitFor('succeeded');
  await page.goto('/admin/agents?tab=review');
  await page.getByRole('button', { name: 'Chấp nhận' }).first().click();
  await expect(page.getByText('Trạng thái duyệt: accepted').first()).toBeVisible();
});

test('SEO: phân tích, có thử nghiệm đã giữ và đã khôi phục; chặn chuyển hướng vòng', async ({ page }) => {
  await loginAs(page, 'owner');
  await page.goto('/admin/seo?tab=loop');
  await expect(page.getByRole('cell', { name: 'kept' })).toHaveCount(1);
  await expect(page.getByRole('cell', { name: 'rolled_back' })).toHaveCount(1);
  await page.getByLabel('Nguồn').selectOption('test');
  await page.getByRole('button', { name: 'Phân tích ngay' }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await page.goto('/admin/seo?tab=redirects');
  for (const [from, to] of [['/cu-a', '/moi-b'], ['/moi-b', '/cu-a']]) {
    await page.getByLabel('Từ đường dẫn').fill(from);
    await page.getByLabel('Đến đường dẫn').fill(to);
    await page.getByRole('button', { name: 'Thêm' }).click();
    await expect(page.getByRole('status')).toBeVisible();
  }
  await expect(page.getByRole('status')).toContainText(/vòng/i);
});

test('quyền: khách chưa đăng nhập và vai trò không đủ quyền', async ({ page }) => {
  await page.goto('/admin/crm');
  await expect(page).toHaveURL(/\/admin\/login/);
  expect((await page.request.get('/admin/export/leads')).status()).toBe(401);
  await loginAs(page, 'analyst');
  expect((await page.request.get('/admin/export/leads')).status()).toBe(403);
  await page.goto('/admin/settings');
  await expect(page.getByText('không có quyền')).toBeVisible();
  const bad = await page.request.post('/api/v1/leads', { headers: { origin: 'http://xau.example' }, data: {} });
  expect(bad.status()).toBe(403);
});
