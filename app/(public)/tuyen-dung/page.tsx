import type { Metadata } from 'next';
import { Breadcrumb, Empty, EntryCard, Hero } from '@/components/ui';
import { listPublished } from '@/lib/entries';

export const metadata: Metadata = { title: 'Tuyển dụng', alternates: { canonical: '/tuyen-dung' } };
export default async function Page() {
  const jobs = await listPublished(['job']);
  return (
    <>
      <Hero title="Tuyển dụng" lead="Vị trí đang mở tại SataGo." />
      <div className="wrap pb-12"><Breadcrumb items={[['Tuyển dụng']]} />
        {jobs.length ? <div className="grid-cards">{jobs.map((j) => <EntryCard key={j.id} item={j} />)}</div> : <Empty>Hiện chưa có vị trí đang tuyển.</Empty>}
      </div>
    </>
  );
}
