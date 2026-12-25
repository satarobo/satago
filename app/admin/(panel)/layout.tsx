import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ROLES, type Permission } from '@/config/business';
import { can } from '@/lib/rbac';
import { requireActor } from '@/lib/session';
import { logoutAction } from '../actions';

export const metadata: Metadata = { title: 'Quản trị', robots: { index: false, follow: false } };
const NAV: [string, string, Permission[]][] = [
  ['/admin', 'Tổng quan', ['dashboard.read']], ['/admin/catalog', 'Sản phẩm', ['catalog.read']], ['/admin/content', 'Nội dung (CMS)', ['content.read']],
  ['/admin/seo', 'SEO Center', ['seo.read']], ['/admin/growth', 'Agent tăng trưởng', ['seo.read']], ['/admin/agents', 'AI Agent Center', ['agent.read']], ['/admin/crm', 'CRM Center', ['crm.read_all', 'crm.read_assigned']],
  ['/admin/assets', 'Thư viện ảnh', ['asset.edit']], ['/admin/settings', 'Cài đặt', ['settings.manage']],
];

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireActor();
  const menu = (
    <ul className="grid gap-1">{NAV.filter(([, , p]) => p.some((x) => can(actor, x))).map(([href, label]) => <li key={href}><Link href={href} className="flex min-h-11 items-center rounded-lg px-3 hover:bg-white/10">{label}</Link></li>)}</ul>
  );
  const who = (
    <div className="mt-4 border-t border-white/20 pt-4 text-sm">
      <p>{actor.name}<br /><span className="opacity-80">{ROLES[actor.role]}</span></p>
      <form action={logoutAction}><button className="btn-sm mt-2 min-h-11 text-ink">Đăng xuất</button></form>
    </div>
  );
  return (
    <div className="min-h-screen bg-soft lg:grid lg:grid-cols-[240px_1fr]">
      <details className="bg-ink p-3 text-white lg:hidden"><summary className="min-h-11 cursor-pointer py-2 font-semibold">SataGo · Menu quản trị</summary>{menu}{who}</details>
      <aside className="hidden bg-ink p-4 text-white lg:block"><img src="/brand/logo-white.svg" alt="SataGo" className="mb-6 w-[140px]" />{menu}{who}</aside>
      <main className="min-w-0 p-4 md:p-8">{children}</main>
    </div>
  );
}
