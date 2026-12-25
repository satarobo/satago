import type { Metadata } from 'next';
import Link from 'next/link';
import { ArticleCard } from '@/components/article';
import { flat, type SearchParams } from '@/components/filters';
import { Breadcrumb, CtaBand, Empty, EntryCard, Pager, Section } from '@/components/ui';
import { KNOWLEDGE_CATEGORIES } from '@/config/business';
import { listPublished, searchPublished } from '@/lib/entries';
import { filterList } from '@/lib/listing';

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const filtered = Object.values(await flat(searchParams)).some(Boolean);
  return { title: 'Trung tâm kiến thức', description: 'Giáo dục trải nghiệm, ngoại khóa, an toàn học đường.', alternates: { canonical: '/kien-thuc' }, robots: filtered ? { index: false, follow: true } : undefined };
}

const RANGES = { '1': '1 tháng gần nhất', '3': '3 tháng gần nhất', '6': '6 tháng gần nhất' } as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const p = await flat(searchParams);
  const found = await searchPublished(p.q ?? '', ['article']);
  const months = p.t && p.t in RANGES ? Number(p.t) : 0;
  const from = months ? Date.now() - months * 30 * 86400_000 : p.from && DATE.test(p.from) ? Date.parse(`${p.from}T00:00:00+07:00`) : 0;
  const to = p.to && DATE.test(p.to) && !months ? Date.parse(`${p.to}T23:59:59+07:00`) : Infinity;
  const inRange = found.filter((i) => { const t = i.publishedAt ? new Date(i.publishedAt).getTime() : 0; return t >= from && t <= to; });
  const list = filterList(inRange, p, { category: 'category' });
  const used = new Set((await listPublished(['article'])).map((a) => a.data.category));
  const topics = await listPublished(['topic']);
  const href = (extra: Record<string, string>) => {
    const q = new URLSearchParams(Object.entries({ q: p.q, category: p.category, ...extra }).filter(([, v]) => v) as [string, string][]).toString();
    return q ? `/kien-thuc?${q}` : '/kien-thuc';
  };
  const chip = 'inline-flex min-h-10 items-center rounded-full border border-line bg-white px-4 text-sm font-semibold hover:bg-soft aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-white';
  const range = !months && (p.from || p.to) ? 'Theo ngày đã chọn' : months ? RANGES[p.t as keyof typeof RANGES] : 'Tin mới nhất';
  return (
    <>
      <div className="wrap"><Breadcrumb items={[['Kiến thức']]} />
        <header className="py-6"><h1 className="h1">Kiến thức du lịch giáo dục và trải nghiệm</h1><p className="mt-3 max-w-2xl text-lg text-muted">Bài viết thực hành cho thầy cô và ba mẹ chuẩn bị những chuyến đi có ý nghĩa. Đọc tự do, không cần đăng ký.</p></header>
      </div>
      <div className="bg-soft"><form action="/kien-thuc" className="wrap flex gap-3 py-8"><input name="q" aria-label="Tìm bài viết" placeholder="Tìm bài viết, ví dụ: ngoại khóa, trại hè" className="input" defaultValue={p.q} /><button className="btn-primary" data-event="search_submit">Tìm</button></form></div>
      <div className="wrap py-8">
        <nav aria-label="Chuyên mục" className="flex flex-wrap gap-2">
          <Link href={href({ category: '' })} aria-current={p.category ? undefined : 'page'} className={chip}>Tất cả</Link>
          {Object.entries(KNOWLEDGE_CATEGORIES).filter(([k]) => used.has(k) || p.category === k).map(([k, l]) => <Link key={k} href={href({ category: k })} aria-current={p.category === k ? 'page' : undefined} className={chip}>{l}</Link>)}
        </nav>
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl border border-line bg-soft p-4">
          <Link href={href({})} aria-current={range === 'Tin mới nhất' ? 'page' : undefined} className={chip}>Tin mới nhất</Link>
          {Object.entries(RANGES).map(([k, l]) => <Link key={k} href={href({ t: k })} aria-current={p.t === k ? 'page' : undefined} className={chip}>{l}</Link>)}
          <form action="/kien-thuc" className="flex flex-wrap items-end gap-2">
            {p.q && <input type="hidden" name="q" value={p.q} />}{p.category && <input type="hidden" name="category" value={p.category} />}
            <label className="text-sm font-medium">Từ<input type="date" name="from" defaultValue={p.from} className="input block" /></label>
            <label className="text-sm font-medium">Đến<input type="date" name="to" defaultValue={p.to} className="input block" /></label>
            <button className="btn-primary">Xem</button>
          </form>
        </div>
        <p className="mt-5 font-semibold">{range} · {list.total} bài</p>
        <div className="mt-3">
          {list.items.length ? <div className="grid-cards">{list.items.map((i) => <ArticleCard key={i.id} item={i} />)}</div> : <Empty>Chưa có bài viết trong mục này.</Empty>}
          <Pager page={list.page} pages={list.pages} params={p} base="/kien-thuc" />
        </div>
      </div>
      {topics.length > 0 && !p.q && !p.category && <Section title="Cụm chủ đề" soft><div className="grid-cards">{topics.map((t) => <EntryCard key={t.id} item={t} />)}</div></Section>}
      <CtaBand title="Cần SataGo gợi ý hoạt động theo độ tuổi?" href="/tu-van" label="Trao đổi với SataGo" />
    </>
  );
}
