import { PAGE_IMAGES, staticImage } from '@/config/images';
import type { Metadata } from 'next';
import { flat, type SearchParams } from '@/components/filters';
import { ProgramList } from '@/components/program-list';
import { Breadcrumb, Hero } from '@/components/ui';

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const p = await flat(searchParams);
  return { title: 'Chương trình trải nghiệm', description: 'Tìm chương trình theo khối lớp, chủ đề, khu vực và thời lượng.', alternates: { canonical: '/chuong-trinh' },
    robots: Object.values(p).some(Boolean) ? { index: false, follow: true } : undefined };
}
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <Hero image={staticImage(PAGE_IMAGES['chuong-trinh'])} title="Chương trình trải nghiệm" lead="Chọn theo khối lớp, chủ đề, khu vực và thời lượng." />
      <div className="wrap"><Breadcrumb items={[['Chương trình']]} /></div>
      <ProgramList base="/chuong-trinh" params={await flat(searchParams)} />
    </>
  );
}
