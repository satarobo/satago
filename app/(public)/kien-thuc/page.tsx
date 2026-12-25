import type { Metadata } from 'next';
import Link from 'next/link';
import { flat, type SearchParams } from '@/components/filters';
import { Breadcrumb, Empty, EntryCard, Hero, Pager, Section } from '@/components/ui';
import { KNOWLEDGE_CATEGORIES } from '@/config/business';
import { listPublished, searchPublished } from '@/lib/entries';
import { filterList } from '@/lib/listing';

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const filtered = Object.values(await flat(searchParams)).some(Boolean);
  return { title: 'Trung tâm kiến thức', description: 'Giáo dục trải nghiệm, ngoại khóa, an toàn học đường.', alternates: { canonical: '/kien-thuc' }, robots: filtered ? { index: false, follow: true } : undefined };
}
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const p = await flat(searchParams);
  const list = filterList(await searchPublished(p.q ?? '', ['article']), p, { category: 'category' });
  const topics = await listPublished(['topic']);
  return (
    <>
      <Hero title="Trung tâm kiến thức" lead="Cho thầy cô và ba mẹ chuẩn bị những chuyến đi có ý nghĩa.">
        <form action="/kien-thuc" className="flex max-w-xl gap-2"><input name="q" aria-label="Tìm bài viết" placeholder="Tìm bài viết" className="input" defaultValue={p.q} /><button className="btn-primary" data-event="search_submit">Tìm</button></form>
      </Hero>
      <div className="wrap"><Breadcrumb items={[['Kiến thức']]} />
        <nav aria-label="Chuyên mục" className="flex flex-wrap gap-2">
          <Link href="/kien-thuc" className="badge min-h-9 py-1.5">Tất cả</Link>
          {Object.entries(KNOWLEDGE_CATEGORIES).map(([k, l]) => <Link key={k} href={`/kien-thuc?category=${k}`} aria-current={p.category === k ? 'page' : undefined} className="badge min-h-9 py-1.5 aria-[current=page]:bg-primary aria-[current=page]:text-white">{l}</Link>)}
        </nav>
        <div className="py-8">
          {list.items.length ? <div className="grid-cards">{list.items.map((i) => <EntryCard key={i.id} item={i} />)}</div> : <Empty>Chưa có bài viết trong mục này.</Empty>}
          <Pager page={list.page} pages={list.pages} params={p} base="/kien-thuc" />
        </div>
      </div>
      {topics.length > 0 && !p.q && !p.category && <Section title="Cụm chủ đề" soft><div className="grid-cards">{topics.map((t) => <EntryCard key={t.id} item={t} />)}</div></Section>}
    </>
  );
}
