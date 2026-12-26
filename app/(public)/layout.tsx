import Link from 'next/link';
import type { ReactNode } from 'react';
import { Header } from '@/components/nav';
import { Tracker } from '@/components/tracker';
import { COMPANY, SITE } from '@/config/business';

const FOOTER: [string, [string, string][]][] = [
  ['Khám phá', [['/chuong-trinh', 'Chương trình'], ['/diem-den', 'Điểm đến'], ['/kien-thuc', 'Kiến thức'], ['/hoi-dap', 'Hỏi đáp']]],
  ['SataGo', [['/ve-satago', 'Về SataGo'], ['/an-toan-hoc-duong', 'An toàn học đường'], ['/guidego', 'GuideGo'], ['/tuyen-dung', 'Tuyển dụng']]],
  ['Liên hệ', [['/tu-van', 'Gửi yêu cầu tư vấn'], ['/lien-he', 'Liên hệ'], ['/hop-tac', 'Hợp tác'], ['/chinh-sach/quyen-rieng-tu', 'Quyền riêng tư'], ['/chinh-sach/dieu-khoan', 'Điều khoản'], ['/chinh-sach/cookie', 'Cookie']]],
];

/** Trang công khai không được giữ khách chờ quá lâu khi cơ sở dữ liệu trục trặc. */
export const maxDuration = 20;

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Header />
      <main id="noi-dung" className="min-h-[60vh]">{children}</main>
      <footer className="bg-ink text-white">
        <div className="wrap grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-4">
          <div><img src="/brand/logo-white.svg" alt="SataGo" className="w-[160px]" /><p className="mt-4 text-sm">{SITE.descriptor}.<br />{SITE.slogan}.</p></div>
          {FOOTER.map(([title, links]) => (
            <nav key={title} aria-label={title}><p className="font-semibold">{title}</p><ul className="mt-2">{links.map(([href, label]) => <li key={href}><Link href={href} className="inline-block min-h-9 py-1 text-sm hover:underline">{label}</Link></li>)}</ul></nav>
          ))}
        </div>
        <div className="wrap border-t border-white/20 py-4 text-xs leading-relaxed">
          <p className="font-semibold">SataGo do {COMPANY.legalName} vận hành</p>
          <p>Mã số doanh nghiệp: {COMPANY.taxId} {COMPANY.taxIssued}</p>
          <p>Địa chỉ: {COMPANY.address}</p>
          <p>Điện thoại: <a className="underline" href={COMPANY.phoneHref}>{COMPANY.phone}</a> · Email: <a className="underline" href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a></p>
        </div>
      </footer>
      <Tracker />
    </>
  );
}
