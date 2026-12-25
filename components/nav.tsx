'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

const NAV = [['/chuong-trinh', 'Chương trình'], ['/nha-truong', 'Nhà trường'], ['/phu-huynh', 'Phụ huynh'], ['/diem-den', 'Điểm đến'], ['/kien-thuc', 'Kiến thức'], ['/ve-satago', 'Về SataGo']] as const;

export function Header() {
  const path = usePathname();
  const [open, setOpen] = useState<string | null>(null);
  const shown = open === path;
  const links = NAV.map(([href, label]) => (
    <Link key={href} href={href} onClick={() => setOpen(null)} aria-current={path.startsWith(href) ? 'page' : undefined}
      className="flex min-h-11 items-center rounded-lg px-3 font-medium hover:bg-soft aria-[current=page]:text-primary aria-[current=page]:underline">{label}</Link>
  ));
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white">
      <a href="#noi-dung" className="sr-only focus:not-sr-only focus:absolute focus:bg-white focus:p-3">Đến nội dung chính</a>
      <div className="wrap flex min-h-16 items-center justify-between gap-3">
        <Link href="/" className="shrink-0"><img src="/brand/logo.svg" alt="SataGo — trang chủ" className="h-auto w-[144px]" /></Link>
        <nav aria-label="Chính" className="hidden gap-1 text-[15px] lg:flex">{links}</nav>
        <div className="flex items-center gap-2">
          <Link href="/tim-kiem" className="btn-sm min-h-11" aria-label="Tìm kiếm">Tìm</Link>
          <Link href="/tu-van" className="btn-primary hidden sm:inline-flex" data-cta="header_tu_van">Tư vấn</Link>
          <button type="button" className="btn-sm min-h-11 lg:hidden" aria-expanded={shown} aria-controls="menu-di-dong" onClick={() => setOpen(shown ? null : path)}>{shown ? 'Đóng' : 'Menu'}</button>
        </div>
      </div>
      {shown && <nav id="menu-di-dong" aria-label="Chính" className="wrap flex flex-col border-t border-line py-2 lg:hidden">{links}<Link href="/tu-van" onClick={() => setOpen(null)} className="btn-primary mt-2">Tư vấn</Link></nav>}
    </header>
  );
}
