import { DURATIONS, GRADE_BANDS, REGIONS, THEMES } from '@/config/business';
import { searchPublished } from '@/lib/entries';
import { filterList } from '@/lib/listing';
import { Filters } from './filters';
import { ViewEvent } from './tracker';
import { Empty, EntryCard, Pager } from './ui';

export async function ProgramList({ base, params, category }: { base: string; params: Record<string, string | undefined>; category?: string }) {
  const all = (await searchPublished(params.q ?? '', ['program'])).filter((i) => !category || i.data.category === category);
  const list = filterList(all, params, { grade: 'gradeBands', theme: 'themes', region: 'regions', duration: 'duration' });
  return (
    <div className="wrap grid gap-6 py-8 lg:grid-cols-[260px_1fr]">
      <Filters base={base} values={params} query={params.q} facets={[{ name: 'grade', label: 'Khối lớp', options: GRADE_BANDS }, { name: 'theme', label: 'Chủ đề', options: THEMES }, { name: 'region', label: 'Khu vực', options: REGIONS }, { name: 'duration', label: 'Thời lượng', options: DURATIONS }]} />
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p data-testid="result-count">{list.total} chương trình</p>
          <form action={base} className="flex items-center gap-2">
            {Object.entries(params).filter(([k, v]) => v && !['sort', 'page'].includes(k)).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
            <label className="flex items-center gap-2 text-sm">Sắp xếp <select name="sort" className="input w-auto" defaultValue={params.sort ?? ''}><option value="">Mới nhất</option><option value="title">Tên A–Z</option></select></label>
            <button className="btn-sm min-h-11">Áp dụng</button>
          </form>
        </div>
        {list.items.length ? <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">{list.items.map((i) => <EntryCard key={i.id} item={i} />)}</div>
          : <Empty>Chưa có chương trình phù hợp. Hãy bỏ bớt bộ lọc hoặc <a className="underline" href="/tu-van">gửi nhu cầu cho SataGo</a>.</Empty>}
        <Pager page={list.page} pages={list.pages} params={params} base={base} />
        {params.q && <ViewEvent name="search_submit" slug="chuong-trinh" />}
      </div>
    </div>
  );
}
