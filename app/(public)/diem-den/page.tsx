import { PAGE_IMAGES, staticImage } from '@/config/images';
import type { Metadata } from 'next';
import { Filters, flat, type SearchParams } from '@/components/filters';
import { Breadcrumb, Empty, EntryCard, Hero, Pager } from '@/components/ui';
import { GRADE_BANDS, REGIONS, THEMES } from '@/config/business';
import { searchPublished } from '@/lib/entries';
import { filterList } from '@/lib/listing';

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const filtered = Object.values(await flat(searchParams)).some(Boolean);
  return { title: 'Điểm đến giáo dục', alternates: { canonical: '/diem-den' }, robots: filtered ? { index: false, follow: true } : undefined };
}
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const p = await flat(searchParams);
  // Chỉ điểm đến đã xác minh được công khai; điểm giả lập chỉ hiện khi bật dữ liệu mẫu.
  const all = (await searchPublished(p.q ?? '', ['destination'])).filter((d) => d.data.verified || d.origin === 'sample');
  const list = filterList(all, p, { region: 'region', theme: 'themes', grade: 'gradeBands' });
  return (
    <>
      <Hero image={staticImage(PAGE_IMAGES['diem-den'])} title="Điểm đến giáo dục" lead="Chỉ công bố điểm đến sau khi đã xác minh." />
      <div className="wrap">
        <Breadcrumb items={[['Điểm đến']]} />
        <div className="grid gap-6 py-6 lg:grid-cols-[260px_1fr]">
          <Filters base="/diem-den" values={p} query={p.q} facets={[{ name: 'region', label: 'Khu vực', options: REGIONS }, { name: 'theme', label: 'Chủ đề', options: THEMES }, { name: 'grade', label: 'Khối lớp', options: GRADE_BANDS }]} />
          <div>
            <p className="mb-4">{list.total} điểm đến</p>
            {list.items.length ? <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">{list.items.map((i) => <EntryCard key={i.id} item={i} />)}</div> : <Empty>Chưa có điểm đến đã xác minh phù hợp.</Empty>}
            <Pager page={list.page} pages={list.pages} params={p} base="/diem-den" />
          </div>
        </div>
      </div>
    </>
  );
}
