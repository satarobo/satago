import { expect, test } from '@playwright/test';
import { loginAs } from './helpers';

const PUBLIC: [string, string][] = [
  ['01-trang-chu', '/'], ['02-chuong-trinh', '/chuong-trinh'], ['03-chi-tiet-chuong-trinh', '/chuong-trinh/nong-trai-xanh'], ['04a-nha-truong', '/nha-truong'], ['04b-phu-huynh', '/phu-huynh'],
  ['05-diem-den', '/diem-den'], ['06-chi-tiet-diem-den', '/diem-den/nong-trai-mau'], ['07-kien-thuc', '/kien-thuc'], ['08-cum-chu-de', '/kien-thuc/giao-duc-trai-nghiem'],
  ['09-bai-viet', '/kien-thuc/giao-duc-trai-nghiem-la-gi'], ['10-tu-van', '/tu-van'], ['17-lien-he', '/lien-he'], ['18-hop-tac', '/hop-tac'], ['19-ve-satago', '/ve-satago'],
  ['20-an-toan', '/an-toan-hoc-duong'], ['21-guidego', '/guidego'], ['22-tuyen-dung', '/tuyen-dung'], ['23-hoi-dap', '/hoi-dap'], ['24-chinh-sach', '/chinh-sach/quyen-rieng-tu'], ['25-tim-kiem', '/tim-kiem?q=robot'],
];
const ADMIN: [string, string][] = [
  ['11-dashboard', '/admin'], ['12-san-pham', '/admin/catalog?kind=program'], ['13-cms', '/admin/content?kind=article'], ['14-seo', '/admin/seo'], ['14b-vong-phan-hoi', '/admin/seo?tab=loop'],
  ['14c-kiem-tra', '/admin/seo?tab=audit'], ['15-agent', '/admin/agents'], ['16-crm', '/admin/crm'], ['26-anh', '/admin/assets'], ['27-cai-dat', '/admin/settings'],
];

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test(`mọi màn hình ở ${width}px: tải được, không tràn ngang, không lỗi console`, async ({ page }) => {
    test.setTimeout(240000);
    await page.setViewportSize({ width, height });
    const errors: string[] = [], overflow: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(`${page.url()} ${m.text()}`));
    page.on('pageerror', (e) => errors.push(`${page.url()} ${e.message}`));
    const visit = async (name: string, path: string) => {
      const res = await page.goto(path, { waitUntil: 'networkidle' });
      expect.soft(res!.status(), path).toBe(200);
      await expect.soft(page.locator('h1'), path).toHaveCount(1);
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (extra > 1) overflow.push(`${path} +${extra}px`);
      await page.screenshot({ path: `test-results-anh/${width}/${name}.png`, fullPage: true });
    };
    for (const [n, p] of PUBLIC) await visit(n, p);
    await loginAs(page, 'owner');
    for (const [n, p] of ADMIN) await visit(n, p);
    expect.soft(overflow).toEqual([]);
    expect(errors).toEqual([]);
  });
}
