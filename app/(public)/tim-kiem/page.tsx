import type { Metadata } from 'next';
import Link from 'next/link';
import { flat, type SearchParams } from '@/components/filters';
import { Empty, EntryCard, Hero } from '@/components/ui';
import { searchPublished } from '@/lib/entries';

export const metadata: Metadata = { title: 'Tìm kiếm', robots: { index: false, follow: true } };
const TABS = { program: 'Chương trình', destination: 'Điểm đến', article: 'Bài viết' } as const;
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const p = await flat(searchParams);
  const tab = (p.tab && p.tab in TABS ? p.tab : 'program') as keyof typeof TABS;
  const results = p.q ? await searchPublished(p.q, ['program', 'destination', 'article']) : [];
  const shown = results.filter((r) => r.kind === tab);
  return (
    <>
      <Hero title="Tìm kiếm"><form action="/tim-kiem" className="flex max-w-xl gap-2"><input name="q" aria-label="Từ khóa tìm kiếm" className="input" defaultValue={p.q} /><input type="hidden" name="tab" value={tab} /><button className="btn-primary" data-event="search_submit">Tìm</button></form></Hero>
      <div className="wrap py-8">
        <nav aria-label="Loại kết quả" className="mb-6 flex flex-wrap gap-2">{Object.entries(TABS).map(([k, l]) => <Link key={k} className="btn-sm min-h-11 aria-[current=page]:bg-primary aria-[current=page]:text-white" aria-current={k === tab ? 'page' : undefined} href={`/tim-kiem?${new URLSearchParams({ q: p.q ?? '', tab: k })}`}>{l} ({results.filter((r) => r.kind === k).length})</Link>)}</nav>
        {shown.length ? <div className="grid-cards">{shown.map((r) => <EntryCard key={r.id} item={r} />)}</div> : <Empty>{p.q ? 'Không có kết quả trong mục này.' : 'Nhập từ khóa để tìm.'}</Empty>}
      </div>
    </>
  );
}
