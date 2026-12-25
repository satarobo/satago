import Link from 'next/link';
import type { ReactNode } from 'react';
import { can, type Actor } from '@/lib/rbac';
import type { Permission } from '@/config/business';

export const Title = ({ children, actions }: { children: ReactNode; actions?: ReactNode }) => (
  <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h1 className="h2">{children}</h1>{actions}</div>
);
export const Panel = ({ title, children }: { title: string; children: ReactNode }) => <section className="card mb-6"><h2 className="h3 mb-3">{title}</h2>{children}</section>;
export const Tabs = ({ base, tabs, current }: { base: string; tabs: Record<string, string>; current: string }) => (
  <nav aria-label="Thẻ" className="mb-5 flex flex-wrap gap-2">{Object.entries(tabs).map(([k, l]) => <Link key={k} href={`${base}?tab=${k}`} aria-current={k === current ? 'page' : undefined} className="btn-sm min-h-11 aria-[current=page]:bg-primary aria-[current=page]:text-white">{l}</Link>)}</nav>
);
export const Table = ({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) => (
  empty ? <p className="text-muted">Chưa có dữ liệu.</p> : <div className="scroll-x"><table className="table"><thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>
);
export const OriginBadge = ({ origin }: { origin: string }) => origin === 'real' ? <span className="badge">Thật</span> : <span className="badge-sample">{origin === 'sample' ? 'Mẫu' : 'Kiểm thử'}</span>;
export const Denied = () => <p className="card text-danger">Vai trò của bạn không có quyền xem mục này.</p>;
export const guard = (actor: Actor, permission: Permission) => can(actor, permission);
