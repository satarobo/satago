import Link from 'next/link';
import type { ReactNode } from 'react';
import { DURATIONS, GRADE_BANDS, REGIONS, THEMES } from '@/config/business';
import { kindSpec } from '@/config/fields';
import type { Published } from '@/lib/entries';
import { siteUrl } from '@/lib/settings';

export const SampleBadge = ({ origin }: { origin: string }) => (origin === 'sample' ? <span className="badge-sample">Dữ liệu mẫu – chưa mở bán</span> : null);

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
export function Breadcrumb({ items }: { items: [string, string?][] }) {
  const all: [string, string?][] = [['Trang chủ', '/'], ...items];
  return (
    <nav aria-label="Đường dẫn" className="py-3 text-sm text-muted">
      <ol className="flex flex-wrap gap-1">
        {all.map(([label, href], i) => <li key={label} className="flex gap-1">{href && i < all.length - 1 ? <Link className="underline" href={href}>{label}</Link> : <span aria-current="page">{label}</span>}{i < all.length - 1 && <span aria-hidden>/</span>}</li>)}
      </ol>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: all.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, ...(href ? { item: siteUrl() + href } : {}) })) }} />
    </nav>
  );
}
export function Hero({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) {
  return (
    <section className="border-b border-line bg-soft">
      <div className="wrap py-10 md:py-16">
        <h1 className="h1 max-w-3xl">{title}</h1>
        {lead && <p className="mt-3 max-w-2xl text-lg text-muted">{lead}</p>}
        {children && <div className="mt-6">{children}</div>}
      </div>
    </section>
  );
}
export const Section = ({ title, lead, children, soft }: { title: string; lead?: string; children: ReactNode; soft?: boolean }) => (
  <section className={soft ? 'bg-soft' : ''}>
    <div className="wrap py-10 md:py-14">
      <h2 className="h2">{title}</h2>
      {lead && <p className="mt-2 max-w-2xl text-muted">{lead}</p>}
      <div className="mt-6">{children}</div>
    </div>
  </section>
);
export const Empty = ({ children }: { children: ReactNode }) => <div className="card bg-soft text-center text-muted">{children}</div>;

export const labels = (map: Record<string, string>, values?: string[] | string) => (Array.isArray(values) ? values : values ? [values] : []).map((v) => map[v] ?? v);

export function EntryCard({ item }: { item: Published }) {
  const d = item.data;
  const chips = [...labels(GRADE_BANDS, d.gradeBands), ...labels(THEMES, d.themes), ...labels(REGIONS, d.regions ?? d.region), ...labels(DURATIONS, d.duration)];
  return (
    <article className="card relative flex flex-col gap-3 hover:border-primary-light">
      {d.imageId ? <img src={`/api/media/${d.imageId}`} alt="" loading="lazy" className="aspect-[16/9] w-full rounded-xl object-cover" />
        : <div aria-hidden className="flex aspect-[16/9] items-center justify-center rounded-xl bg-soft"><img src="/brand/symbol.svg" alt="" className="h-12 opacity-60" /></div>}
      <SampleBadge origin={item.origin} />
      <h3 className="h3"><Link href={kindSpec(item.kind).path(item.slug)} className="after:absolute after:inset-0">{d.title}</Link></h3>
      <p className="text-sm text-muted">{d.summary}</p>
      {chips.length > 0 && <p className="mt-auto flex flex-wrap gap-1">{chips.map((c) => <span key={c} className="badge">{c}</span>)}</p>}
    </article>
  );
}
export function CtaBand({ title, href, label }: { title: string; href: string; label: string }) {
  return (
    <section className="bg-primary text-white">
      <div className="wrap flex flex-col items-start gap-4 py-10 md:flex-row md:items-center md:justify-between">
        <p className="h2 max-w-2xl">{title}</p>
        <Link href={href} className="btn bg-white text-primary hover:bg-soft" data-cta={label}>{label}</Link>
      </div>
    </section>
  );
}
export function Pager({ page, pages, params, base }: { page: number; pages: number; params: Record<string, string | undefined>; base: string }) {
  if (pages <= 1) return null;
  const href = (p: number) => `${base}?${new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, v]) => v)) as Record<string, string>, page: String(p) })}`;
  return (
    <nav aria-label="Phân trang" className="mt-8 flex items-center justify-center gap-3">
      {page > 1 && <Link className="btn-sm" href={href(page - 1)}>← Trước</Link>}
      <span className="text-sm">Trang {page}/{pages}</span>
      {page < pages && <Link className="btn-sm" href={href(page + 1)}>Sau →</Link>}
    </nav>
  );
}
